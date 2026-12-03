const assert = require('node:assert/strict');
const navigation = require('../workspace-navigation.js');

const ids = navigation.modules.map(item => item.id);
assert.equal(ids.length, 20, 'canonical registry has one entry per master-menu destination');
assert.equal(new Set(ids).size, ids.length, 'module IDs are unique');
assert.ok(navigation.modules.every(item => item.label && item.icon && item.group && Array.isArray(item.tabs) && item.permissions.length && item.supportedDataModes.length));

const byId = id => navigation.modules.find(item => item.id === id);
for (const [id, group] of [
  ['dashboard', 'Workspace'], ['daily-schedule', 'Workspace'], ['master-timetable', 'Workspace'],
  ['staff-management', 'School Management'], ['student-management', 'School Management'],
  ['class-management', 'School Management'], ['timetable-management', 'School Management'],
  ['attendance', 'Student Services'], ['student-movements', 'Student Services'],
  ['classroom-management', 'Student Services'], ['student-support', 'Student Services'],
  ['relief-workforce', 'Operations'], ['alerts-notices', 'Operations'], ['reports-analytics', 'Operations'],
  ['account-management', 'System'], ['roles-permissions', 'System'], ['leadership-assignments', 'System'],
  ['audit-activity', 'System'], ['oneschool-import-centre', 'System'], ['settings', 'System']
]) assert.equal(byId(id)?.group, group, `${id} belongs to ${group}`);

assert.equal(navigation.resolveRoute('student-search').moduleId, 'student-management');
assert.equal(navigation.resolveRoute('staff-directory').moduleId, 'staff-management');
assert.equal(navigation.resolveRoute('class-finder').moduleId, 'class-management');
assert.deepEqual(
  { id: navigation.resolveRoute('attendance-review').moduleId, tab: navigation.resolveRoute('attendance-review').tab },
  { id: 'attendance', tab: 'daily-attendance' }
);
assert.equal(navigation.resolveRoute('follow-ups').tab, 'follow-ups');
assert.equal(navigation.resolveRoute('relief-management').tab, 'relief-allocations');
assert.equal(navigation.resolveRoute('department-overview').tab, 'department-reports');
assert.equal(navigation.resolveRoute('timetable', 'teacher').moduleId, 'daily-schedule');
assert.equal(navigation.resolveRoute('timetable', 'admin').moduleId, 'timetable-management');
assert.equal(navigation.resolveRoute('finder', 'teacher').moduleId, 'class-management');
assert.equal(navigation.resolveRoute('search', 'teacher').moduleId, 'student-management');
assert.equal(navigation.resolveRoute('availability', 'admin').tab, 'staff-availability');
assert.equal(navigation.resolveRoute('supervision', 'teacher').tab, 'duties');
assert.equal(navigation.resolveRoute('security', 'admin').moduleId, 'roles-permissions');
assert.equal(navigation.resolveRoute('department', 'staff').tab, 'department-reports');
assert.equal(navigation.resolveRoute('yearlevel', 'admin').tab, 'year-level-reports');
assert.equal(navigation.resolveRoute('unknown-route'), null);

assert.deepEqual(navigation.visibleModules(() => true), [], 'cannot expose destinations until caller confirms implementation');
const displayed = navigation.visibleModules(
  module => module.id !== 'student-support',
  module => ['dashboard', 'student-management', 'student-support'].includes(module.id)
);
assert.deepEqual(displayed.map(item => item.id), ['dashboard', 'student-management'], 'both implementation and permission gates are required');

console.log(`PASS workspace registry: ${ids.length} canonical destinations, aliases and dual navigation gates`);
