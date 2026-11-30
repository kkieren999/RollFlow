const {chromium}=require("playwright-core");
const assert=require("node:assert/strict"),fs=require("node:fs"),http=require("node:http"),path=require("node:path");
const {DEMO_PASSWORD,SAMPLE}=require("../school-sandbox.js");
(async()=>{
 const root=path.join(__dirname,".."),allowed={"/school-sandbox.html":"text/html","/school-sandbox.js":"text/javascript","/styles/school-sandbox.css":"text/css"};
 const server=http.createServer((req,res)=>{if(!allowed[req.url]){res.writeHead(404);res.end();return}res.writeHead(200,{"Content-Type":allowed[req.url]});res.end(fs.readFileSync(root+req.url))});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch({channel:"chrome",headless:true,args:["--no-sandbox"]});
  const page=await browser.newPage();page.setDefaultTimeout(10000);const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
  await page.goto("http://127.0.0.1:"+server.address().port+"/school-sandbox.html");
  for(const k of Object.keys(SAMPLE))await page.locator('input[name="'+k+'"]').setInputFiles({name:k+".csv",mimeType:"text/csv",buffer:Buffer.from(SAMPLE[k])});
  await page.locator('input[name="fictional"]').check();await page.getByRole("button",{name:"Validate and preview"}).click();
  await page.locator('#apply input[name="confirm"]').check();await page.getByRole("button",{name:"Populate school and accounts"}).click();
  await page.getByRole("button",{name:"Bulk activate all"}).click();
  await page.locator('#login select[name="staff_id"]').selectOption("DEMO-T001");await page.locator('#login input').fill("wrong-fictional-password");await page.locator('#login button').click();
  assert.match(await page.locator("#notice").innerText(),/enter the demo password/);
  await page.locator('#login select[name="staff_id"]').selectOption("DEMO-T001");await page.locator('#login input').fill(DEMO_PASSWORD);await page.locator('#login button').click();
  await page.locator("#change").waitFor({state:"visible"});
  assert.equal(await page.locator("#roll").count(),0);
  await page.locator('#change input[name="first"]').fill("Fictional-only-1234");await page.locator('#change input[name="second"]').fill("Fictional-only-1234");await page.locator('#change button').click();
  await page.locator('#roll select').first().selectOption("Present");await page.locator('#roll select').last().selectOption("Absent");await page.locator('#roll button').click();
  assert.equal(await page.locator('#roll tbody tr').count(),2);
  assert(!(await page.locator('#roll').innerText()).includes("Riley"));
  await page.getByRole("button",{name:"Sign out"}).click();await page.reload();
  await page.locator('#login select').selectOption("DEMO-T001");await page.locator('#login button').click();
  assert.equal(await page.locator('#roll select').first().inputValue(),"Present");
  assert.equal(await page.locator('#roll select').last().inputValue(),"Absent");
  await page.getByRole("button",{name:"Sign out"}).click();
  await page.locator('#login select[name="staff_id"]').selectOption("DEMO-T002");await page.locator('#login input').fill(DEMO_PASSWORD);await page.locator('#login button').click();
  await page.locator("#change").waitFor({state:"visible"});
  assert.deepEqual(errors,[]);console.log("Browser upload, bulk activation, password-change rehearsal, scoped roll and persistence passed.");
 }finally{if(browser)await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
