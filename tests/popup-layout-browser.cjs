const assert = require('node:assert/strict');

const popupSizes = [
  ['rf-ui-dialog rf-ui-calendar-dialog', 400],
  ['rf-ui-dialog rf-class-actions', 480],
  ['rf-ui-dialog rf-support-request-dialog', 640],
  ['rf-ui-dialog rf-absence-dialog', 640],
  ['rf-ui-dialog rf-classroom-dialog', 760],
  ['rf-ui-dialog rf-ui-calendar-dialog rf-ui-calendar-dialog--full', 920],
];

async function checkDimensions(page, route, width) {
  for (const [className, desktopWidth] of popupSizes) {
    const result = await page.evaluate(className => {
      const dialog = document.createElement('dialog');
      dialog.className = className;
      const body = document.createElement('div');
      body.style.height = '1500px';
      dialog.append(body);
      document.body.append(dialog);
      dialog.showModal();
      const { width, height, left } = dialog.getBoundingClientRect();
      dialog.remove();
      return { width, height, left };
    }, className);
    const expected = Math.min(desktopWidth, width - 24);
    const context = route + ' at ' + width + 'px: ' + className;
    assert.equal(result.width, expected, context);
    assert.equal(result.left, (width - expected) / 2, context);
    assert(Math.abs(result.height - 0.9 * 800) < 1, context);
  }
}

async function checkPopupLayout(browser, url) {
  const page = await browser.newPage();
  try {
    for (const route of ['', 'school-sandbox.html']) {
      await page.goto(url + route);
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({ width, height: 800 });
        await checkDimensions(page, route, width);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(url);
    await page.locator('#demo-username').fill('teacher');
    await page.locator('#demo-password').fill('teacher');
    await page.locator('#demo-login-form button[type="submit"]').click();
    await page.locator('.nav-primary [data-rf-module="classroom-management"]').click();
    const classroom = page.getByRole('dialog', { name: 'Classroom Management' });
    assert.equal((await classroom.boundingBox()).width, 760);
    await page.keyboard.press('Escape');
    await page.locator('.nav-primary [data-rf-module="student-support"]').click();
    await page.locator('[data-support-new]').click();
    const support = page.getByRole('dialog', { name: 'New support request' });
    assert.equal((await support.boundingBox()).width, 640);
    await page.setViewportSize({ width: 390, height: 500 });
    assert.equal((await support.boundingBox()).width, 366);
    // Simulate a full request so the form scrolls and the actions stay in view.
    const footerVisible = await support.evaluate(dialog => {
      const footer = dialog.querySelector('.rf-ui-footer');
      const extraFields = document.createElement('div');
      extraFields.style.height = '900px';
      footer.before(extraFields);
      const button = footer.querySelector('button[type=submit]');
      const inView = () => {
        const bounds = button.getBoundingClientRect();
        const popup = dialog.getBoundingClientRect();
        return bounds.top >= popup.top && bounds.bottom <= popup.bottom;
      };
      const atStart = inView();
      dialog.scrollTop = 400;
      return atStart && inView();
    });
    assert(footerVisible, 'Support submit button stays in view while scrolling');
    console.log('PASS: five shared popup sizes, consistent phone gutters, and visible form actions.');
  } finally {
    await page.close();
  }
}

module.exports = { checkPopupLayout };
