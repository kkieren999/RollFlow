const assert=require('node:assert/strict');
const M=require('../school-sandbox.js');
const UI=require('../student-services.js');
const {fixture,DAY,NOW}=require('./admin-dashboard.cjs');
const now=new Date(NOW),teacher={actor:'DEMO-T001',mode:'teacher'};
const project=(m,kind,options=teacher)=>M.schoolOperationsProjection(m,kind,options,now,DAY);

let school=fixture(),before=JSON.stringify(school),dashboard=project(school,'dashboard');
assert(dashboard.directory.length,'Role dashboards expose an authorised record directory');
assert(dashboard.directory.every(x=>!JSON.stringify(x).includes('Fictional confidential note')));
assert.equal(dashboard.metricLinks.length,dashboard.metrics.length,'Every supported dashboard metric is actionable');
assert(dashboard.quickActions.some(x=>x.target==='attendance'));
assert(dashboard.views.queue.rows.every(r=>r.actions.some(a=>['review-issue','navigate'].includes(a.id))));
assert.equal(JSON.stringify(school),before,'Dashboard projection remains read-only');

let leadership=M.schoolSetLeadership(school,'DEMO-T003','principal','',now);
const lead={actor:'DEMO-T003',mode:'leadership'},workforce=project(leadership,'workforce',lead);
assert.deepEqual(workforce.views.availability.headers,['Date','Staff','Status','Own lessons','Relief lessons','Total load']);
assert(workforce.views.availability.rows.every(r=>Number.isInteger(r.meta.workload)));
assert.equal(workforce.metricLinks.length,workforce.metrics.length);

const alerts=project(leadership,'alerts',lead);
assert(alerts.filterOptions.category.length);
assert(alerts.views.all.rows.every(r=>r.meta.category&&r.actions.some(a=>a.id==='review-issue')));
assert.equal(alerts.metricLinks.length,alerts.metrics.length);
const state=UI.state();state.category=alerts.views.all.rows[0].meta.category;
assert(UI.matching(alerts.views.all,state).every(r=>r.meta.category===state.category));
assert(!JSON.stringify(alerts).includes('Fictional confidential note'));

const hodSchool=M.schoolSetLeadership(school,'DEMO-T003','hod','English',now),hod=project(hodSchool,'dashboard',{actor:'DEMO-T003',mode:'leadership'});
assert(hod.directory.filter(x=>JSON.parse(x.key)[0]==='class').every(x=>x.detail.includes('English')),'Dashboard search cannot escape HOD scope');
console.log('PASS R5 operations: authorised dashboard directory, actionable metrics, exact issue actions, scoped category filters and workload indicators.');
