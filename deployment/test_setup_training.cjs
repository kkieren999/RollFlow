// The RC2 embedded working wizard supersedes the old static checklist.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('training/index.html','utf8');
const sandbox=fs.readFileSync('training/school-sandbox.html','utf8');
for(const page of [html,sandbox]) assert.ok(page.includes('<meta name="rollflow-version" content="4.0.0-rc.2">'));
assert.ok(html.includes('data-wizard-revision="P1.2-R1"'));
assert.ok(html.includes('Three essential OneSchool reports'));
assert.ok(html.includes('school-sandbox.html'));
assert.ok(sandbox.includes('school-sandbox.js'));
new vm.Script(fs.readFileSync('training/school-sandbox.js','utf8'));
console.log('RC2 embedded wizard and source checks passed; functional browser suites are required separately.');
