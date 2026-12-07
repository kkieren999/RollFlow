const assert = require('node:assert/strict');
const navigation = require('../workspace-navigation.js');

const ids = navigation.modules.map(item => item.id);
assert.equal(ids.length, 21, 'canonical registry has one entry per master-menu destination');
assert.equal(new Set(ids).size, ids.length, 'module IDs are unique');
assert.ok(navigation.modules.every(item => item.label && item.icon && item.group && Array.isArray(item.tabs) && item.permissions.length && item.supportedDataModes.length));

const byId = id => navigation.modules.find(item => item.id === id);
for (const [id, group] of [
  ['dashboard', 'Workspace'], ['daily-schedule', 'Workspace'], ['master-timetable', 'Workspace'],
  ['staff-management', 'School Management'], ['student-management', 'School Management'],
  ['class-management', 'School Management'], ['class-creator', 'School Management'], ['timetable-management', 'School Management'],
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
assert.equal(navigation.resolveRoute('supervision', 'teacher').moduleId, 'daily-schedule');
assert.equal(navigation.resolveRoute('supervision', 'teacher').tab, '', 'Removed secondary views resolve to the single schedule');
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

// The adapter must neither invent routes nor fold independent people/timetable
// workspaces together. Input lists simulate the existing permission decisions.
const adminGroups = navigation.groupsForRoutes('admin', ['timetable','master','classes','students','roles','accounts','audit','security']);
assert.deepEqual(adminGroups.map(g => g.moduleId), [
  'master-timetable','student-management','class-management','timetable-management',
  'account-management','roles-permissions','audit-activity'
]);
assert.deepEqual(adminGroups.find(g => g.moduleId === 'audit-activity').routes, ['security','audit']);
const faculty = navigation.groupsForRoutes('staff', ['students','attendance','department','referrals','followups']);
assert.deepEqual(faculty.flatMap(g => g.routes).sort(), ['attendance','department','followups','referrals','students']);
assert.equal(faculty.find(g => g.moduleId === 'student-management').label, 'Student Management');
assert.deepEqual(navigation.groupsForRoutes('staff', []), []);
assert.deepEqual(navigation.groupsForRoutes('unknown', ['students']), []);
assert.deepEqual(navigation.groupsForRoutes('staff', ['invented-route']), []);
assert.equal(navigation.routeForTarget('student-management','staff',['students']), 'students');
assert.equal(navigation.routeForTarget('student-search','staff',['students']), 'students');
assert.equal(navigation.routeForTarget('student-management','staff',[]), null, 'revoked access has no route');
assert.equal(navigation.routeForTarget('account-management','staff',['students']), null, 'canonical URL cannot expand access');
assert.equal(navigation.routeForTarget('staff-availability','staff',['workforce','availability']), 'availability');
assert.equal(navigation.routeForTarget('staff-availability','staff',['workforce']), null, 'alias cannot substitute an unrelated tab');
assert.equal(navigation.routeForTarget('student-support','imported-teacher',['schedule','support']), 'support');
assert.equal(navigation.routeForTarget('student-support','imported-leader',['overview','workforce']), null, 'imported leader scope stays separate');
assert.equal(navigation.routeForTarget('master-timetable','admin',['master','timetable']), 'master');
assert.equal(navigation.routeForTarget('master-timetable','teacher',['timetable']), null);
assert.equal(navigation.routeForTarget('master-timetable','imported-teacher',['schedule']), null);
assert.equal(navigation.routeForTarget('timetable-management','admin',['master']), null, 'viewing timetable grants no editing route');
console.log('PASS canonical menu adapters, scoped aliases, revoked access and imported context isolation');
