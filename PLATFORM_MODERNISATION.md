# RollFlow platform modernisation

This checklist is the hand-off record for the phased platform work. The first foundation change adds a canonical destination registry and records the current access model. It does not make unfinished menu items visible or create permissions.

## Progress

- [x] Phase 1: inspect current routes, role grants, teaching authority, imported-school boundaries and build/test pipeline.
- [x] Phase 1: add canonical module IDs, menu groups, tab definitions, legacy aliases, supported data modes and a dual-gate visibility helper.
- [x] Phase 1: add automated registry and alias checks to pull request and release verification.
- [ ] Phase 1: connect registry-aware, permission-filtered navigation to both legacy and imported workspaces.
- [ ] Phase 1: consolidate personal profile, preferences, help and sign-out flows across workspaces.
- [ ] Phase 1: add route-handler access checks for every canonical destination and account-switch state.
- [ ] Phase 2: extend Staff Management, Student Management and Class Management to all authorised accounts; deliver Daily Schedule and Master Timetable parity.
- [ ] Phase 3: unify Attendance, Student Movements, Classroom Management and Student Support.
- [ ] Phase 4: role-specific dashboards, Relief & Workforce, Alerts & Notices and Reports & Analytics.
- [ ] Phase 5: administration/system workspace integration and imported-school gaps.
- [ ] Phase 6: account-by-account, responsive, dark-mode, accessibility, performance and release review.

## Current permission inventory (source: `index.html` and `school-sandbox.js`)

### Legacy / training workspace

`RFU_ROLES` is the role-template source. `rfuConfig()` overlays browser-local role, module-disable and expiry settings; `rfuGrants()` resolves module grants; `rfuCan()` checks module/action access; `rfuRecordAllowed()` and its related action helpers apply record scope. These are client-side demo controls, not a protected authorization boundary.

| Role | Current module grants and scope/action |
|---|---|
| System Administrator | Dashboard, Master Timetable: `school:view`; Accounts, Staff, Timetable Management, Imports, Settings: `school:manage`; Security: `school:view`. |
| Principal | Classroom Management: `school:create`; Dashboard, Master Timetable, Classes, Students, Staff, Attendance, Movements, Availability, Reports: `school:view`; Workforce, Relief, Approvals: `school:approve`; Supervision, Calendar, Follow-ups: `school:manage`; Referrals: `school:review`. |
| Deputy Principal | Classroom Management: `school:create`; Dashboard, Master Timetable, Classes, Students, Staff, Attendance, Movements, Workforce, Availability, Reports: `school:view`; Relief, Supervision, Calendar, Follow-ups: `school:manage`; Approvals: `school:approve`; Referrals: `school:review`. |
| Head of Department | Classroom Management: `faculty:create`; Dashboard, Classes, Students, Staff, Attendance, Department, Reports: `faculty:view`; Master Timetable, Calendar: `school:view`; Supervision: `assigned:view`; Follow-ups: `faculty:manage`; Referrals: `faculty:create`; Approvals: `faculty:review`. |
| Year Level Coordinator | Classroom Management: `year:create`; Dashboard, Classes, Students, Attendance, Year Level, Reports: `year:view`; Master Timetable, Calendar: `school:view`; Movements: `year:view`; Follow-ups: `year:manage`; Referrals: `year:create`; Supervision: `assigned:view`. |
| Business Manager | Dashboard, Staff, Master Timetable: `school:view`; Workforce, Availability, Relief, Supervision, Calendar: `school:manage`; Reports: `operations:view`. |
| Administration Officer | Dashboard, Staff, Master Timetable, Classes, Students, Movements, Availability, Supervision, Calendar: `school:view`; Workforce, Relief: `school:manage`; Approvals: `school:create`. |
| Teacher | Classroom Management: `assigned:create`; Dashboard, Schedule, Attendance: `assigned:view`; Master Timetable, Calendar: `school:view`; Classes, Students: `school:view`; Movements, Observations, Referrals: `assigned:create`; Follow-ups: `assigned:manage`; Supervision: `assigned:view`. |
| Learning Support Teacher | Classroom Management: `assigned:create`; Dashboard, Schedule: `assigned:view`; Master Timetable, Calendar: `school:view`; Classes, Students, Supervision: `assigned:view`; Observations: `assigned:create`; Tasks, Follow-ups: `assigned:manage`; Referrals: `assigned:review`; Approvals: `assigned:create`. |
| Teacher Aide | Classroom Management: `assigned:create`; Dashboard, Schedule, Classes, Students, Supervision: `assigned:view`; Calendar: `school:view`; Observations: `assigned:create`; Tasks: `assigned:complete`; Approvals: `assigned:create`. |
| Relief Teacher | Classroom Management: `assigned:create`; Dashboard, Schedule, Classes, Students, Supervision: `assigned:view`; Calendar: `school:view`; Approvals: `assigned:create`. |
| Guidance Officer | Dashboard, Students: `referred:view`; Referrals: `referred:review`; Observations: `referred:create`; Follow-ups: `referred:manage`; Calendar: `school:view`. |

**Teaching authority is separately delegated.** The default is regular teaching for Teacher, relief teaching for Relief Teacher, regular teaching for Learning Support Teacher, and none for administrators, leadership roles and Teacher Aides. A configured teaching mode can change that independently of job title. Expired/deactivated accounts, disabled teaching, missing dated allocations, school closures, future roll dates and disabled attendance block relevant teaching actions. Relief cover only adds the specific allocated lesson. Module grants and data scope remain separate from this teaching schedule.

### Imported fictional school

Imported data uses its own published browser-local snapshot and is not merged with legacy training data. The current imported leadership assignment UI supports one additional leadership role per active imported staff identity, with explicit subject scope for HOD or year scope for YLC, start/expiry dates and the permissions supported by that role. Principal and Deputy scopes are school-wide; Business Manager is workforce/timetable; Administration Officer is directory/attendance/movements/timetable/workforce; HOD is limited to its explicitly selected subject; YLC to its selected year. Learning support and guidance case access follow existing assigned/referred case scopes. Role assignment does not grant teaching authority. Some imported workflows (notably support, movements, import and timetable) have distinct implementations and limits; legacy pages are not a fallback data source for unsupported imported modules.

Imported leadership and legacy training permissions are client-side rehearsals. The local snapshot, public demo credentials and direct administrator views are not secure authentication or production access control. Preserve those warnings and use fictional fixtures only.

## Phase 1 implementation notes

- `workspace-navigation.js` is descriptive metadata. It is not an authorization source.
- `resolveRoute(route, context)` handles the conflicting old `timetable` route by requiring workspace context and preserves selected tabs for known legacy aliases.
- `visibleModules(canAccess, isImplemented)` requires the caller to prove both implementation and access; the current registry marks no new destination as complete.
- Every menu integration must continue to check direct routes, record scopes, fields, actions, exports and mutations. Hidden navigation alone is insufficient.
- Existing static bundle preparation uses `tests/public-assets.json`; keep new browser assets in that allowlist and update workflow paths/checks.

## Release record

Phase 1 registry work is a reviewable foundation change. Run the targeted `node tests/workspace-navigation.cjs` check and the existing relevant regression suites before requesting merge. This phase does not authorize deployment; the repository requires separate deployment approval.
