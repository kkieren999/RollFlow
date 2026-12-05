# RollFlow platform modernisation

This checklist is the hand-off record for the phased platform work. The first foundation change adds a canonical destination registry and records the current access model. The menu adapter groups only routes supplied by the existing workspace renderers. Unfinished destinations and new permissions are not added.

## Original-prompt acceptance

The checklist below records implementation milestones, not full specification acceptance. The final supported acceptance review is in [docs/FINAL_SUPPORTED_ACCEPTANCE.md](docs/FINAL_SUPPORTED_ACCEPTANCE.md). All 735 original ledger rows have dispositions: 703 supported/conditional Complete and 32 explicit Partial. Partial does not mean fulfilled; production installation/authentication/shared storage remain separate. Final release gates and live evidence are recorded in PR #119.

## Implementation milestones

- [x] Phase 1: inspect current routes, role grants, teaching authority, imported-school boundaries and build/test pipeline.
- [x] Phase 1: add canonical module IDs, menu groups, tab definitions, legacy aliases, supported data modes and a dual-gate visibility helper.
- [x] Phase 1: add automated registry and alias checks to pull request and release verification.
- [x] Phase 1: connect registry-aware menu labels and groups to legacy menus and imported teacher/leadership navigation, using existing allowed routes. Full workspace parity remains in later phases.
- [x] Phase 1: add imported staff My Profile, My Preferences, Help & Support and Sign out across teaching, primary leadership and delegated workspaces. Personal settings are scoped to school and identity; profile editing remains unavailable.
- [x] Phase 1: review existing canonical session routes, form/action contexts and account-switch invalidation; add checks for stale selections, expiry and cross-tab access changes. Public browser-local administrator entry points remain a documented demonstration limitation.
- [x] Phase 1: share presentation components across data modes; retain Smart Select, dialogs, status tokens and dashboard/profile patterns; add persistent desktop sidebar collapse and responsive component coverage.
- [x] Phase 2: extend Staff Management, Student Management and Class Management to all authorised accounts; deliver Daily Schedule and Master Timetable parity.
- [x] Phase 3: unify Attendance, Student Movements, Classroom Management and Student Support.
- [x] Phase 4: role-specific dashboards, Relief & Workforce, Alerts & Notices and Reports & Analytics.
- [x] Phase 5: administration/system workspace integration and imported-school gaps.
- [x] Phase 6: account-by-account, responsive, dark-mode, accessibility, performance and release review.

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
- `groupsForRoutes(context, allowedRoutes)` determines canonical menu order, labels and grouping from existing allowed route IDs. Legacy handler attributes and companion tabs are retained. Imported teacher/leadership contexts receive their own scoped route lists; imported support maps to Student Support.
- `routeForTarget()` accepts canonical destinations only when a corresponding route is in the current allowed list, and preserves explicit old workflow aliases. It does not create a universal grant or union delegated contexts.
- Every menu integration must continue to check direct routes, record scopes, fields, actions, exports and mutations. Hidden navigation alone is insufficient.
- Existing static bundle preparation uses `tests/public-assets.json`; keep new browser assets in that allowlist and update workflow paths/checks.

## Release record

Phase 1 registry and navigation integration merged in [PR #94](https://github.com/kkieren999/RollFlow/pull/94) and published as build `0ac0b96a96c6a9562719db23e273ebb3818151dc`.

- All 11 consolidated CI suites passed on the final PR revision, including shared workspace, imported browser, public login, Smart Select, finder/dashboard and browser capacity checks. Separate imported-school and login/shared-workspace workflows also passed.
- Reviewed desktop, 820px tablet and 390px mobile screenshots. Browser tests exercised all 13 training identities, responsive menu fit, keyboard dismissal, canonical targets and restricted-route rejection.
- [Pages publication run 26](https://github.com/kkieren999/RollFlow/actions/runs/47043506070) succeeded after its required regression checks.
- Live verification confirmed the exact build stamp and matching registry asset, administrator sign-in, independent Class Management and Master Timetable destinations, sign-out/account switching, and scoped Business Manager workforce navigation.
- No complete workspace redesign phase is claimed. Next: imported personal-account menu parity, full direct-route/access invalidation review, and remaining shared workspace components. Existing data and action checks remain the authority.


## Imported personal tools increment

The header account menu provides a read-only own profile, active responsibilities, personal theme/density/reduced-animation preferences and contextual help. It preserves the selected responsibility when returning to work. Personal settings use their own school/identity key; they do not alter the published snapshot. Sign-out clears selected records, dates, finder state and delegated form targets. The existing admin embedded views remain administrator workflows rather than staff sessions.

Regression coverage: `tests/imported-personal-browser.cjs` exercises profile privacy, preference persistence and isolation, context preservation, responsive light/dark menus and storage-based identity revocation. The existing imported browser suite uses the new account menu to sign out. Verification and release status will be recorded in the increment's PR.


## Route and access invalidation review

- Canonical navigation resolves only through the current workspace's allowed route IDs. Imported staff routes and primary leadership sections retain existing record scopes. Staff exports are limited to existing supported actions; template download handlers provide fictional templates.
- Existing imported administrator form deny lists are retained. A positive session/context allow list also rejects forms outside teaching, primary leadership, delegated or personal tools. Delegated button handling cannot fall through to ordinary staff mutations merely because a button is marked as a submit control.
- Imported account deactivation, identity replacement, primary leadership loss and roster/allocation scope changes clear selected records and stale forms. Changes to operational records alone keep the existing stale-write protection. Delegation expiry re-evaluates the active context without waiting for navigation.
- Legacy account restrictions/scope changes and expiry clear profiles and contextual state. Inactive legacy staff receive no role-module grants; teaching authority remains separately checked.
- Regression coverage: `tests/access-invalidation-browser.cjs` uses fictional data to exercise crafted routes/forms, selected-context isolation, cross-tab teaching revocation, legacy selected-profile invalidation, inactive grants and time expiry.

These controls apply to demonstration session handlers. Direct unauthenticated imported administrator pages and browser-local storage are still not protected by backend authentication. This review does not turn the public demonstration into secure production RBAC.


## Phase 1 completion review

The foundation implementation is complete. Publication is gated by the full regression workflows; the completion PR records their final results and deployed build. Phase 2 follows this foundation with authorised directory/class management and Daily Schedule/Master Timetable parity (completion recorded below).

| Foundation requirement | Implementation and evidence |
|---|---|
| Route and permission inventory | Inventory above; canonical registry and scoped adapters in `workspace-navigation.js`; `tests/workspace-navigation.cjs`. |
| Shared navigation and personal tools | Canonical menus, grouped companion routes, accessible mobile menu, saved desktop sidebar collapse, both data-mode account tools; shared-workspace and imported-personal browser suites. |
| Shared design and presentation | Existing semantic tokens, buttons, dialogs, Smart Select, finder profiles and dashboard patterns retained. `workspace-ui.js` now owns reusable panels, scoped table headings/scroll regions, empty/loading/error/restricted states, profile tabs and day/week controls. Existing adapters own permissions, trusted cell markup and event handlers. |
| Component integration | Legacy and imported panel/table adapters use the same renderer; Staff and Student Finder share tab/date markup while retaining keyboard handlers. `design-system.html` includes live component examples. |
| Session and route review | Access-invalidation suite covers stale contexts, expiry, cross-tab changes and crafted routes/forms; existing scope checks remain in place. |
| Build and release gates | New assets explicitly allowlisted; component contract/browser suites required in PR checks and before Pages publication. Browser coverage includes light/dark at 1440, 820 and 390px, scroll-region focus, sidebar persistence and mobile navigation. |

This closes the shared foundation, not the later module parity or final Phase 6 account audit. Imported workspaces retain their existing responsive section navigation. The public demonstration still uses browser-local fictional data and does not provide backend authentication or production RBAC. No schema or operational permission grants were changed by the component integration.


## Phase 2 implementation review

Phase 2 connects the existing Staff and Student Finder designs to authorised non-administrator accounts and adds a shared search-first Class Management workspace. Class profiles include scoped rosters, attendance summaries and timetables; authorised training administrators can open the existing class/enrolment editor, and teachers can open existing teaching tools. Unsupported imported editing tools are not presented.

Both data modes provide the same day/week timetable browser with date navigation and year, subject, staff, room, period and text filters. The existing training year-level tile view and teaching timetable geometry remain available. Imported teachers receive class and timetable navigation over their existing teaching/relief allocations. Imported leadership and delegated directory reads derive from their existing timetable, student and workforce scopes; each delegated responsibility remains independent. Browser-local public administrator access remains a demonstration limitation.

`schoolWorkspaceProjection` emits explicitly selected directory/lesson fields and scoped submitted-attendance counts. It excludes account administration fields, support notes, confidential case details and audit content. Student lists intersect the current cohort even in mixed-year classes. New views do not write operational data; existing attendance, teaching and administrative editors retain their action checks.

Verification: `tests/phase2.cjs` covers all six leadership roles, mixed-year cohorts, teaching and relief ownership, delegated isolation, revocation/expiry, field exclusions and presentation contracts. `tests/phase2-browser.cjs` exercises all 13 legacy identities, seven imported primary contexts, a delegated context, responsive light/dark views and read-only snapshot preservation. Existing regression suites remain required before publication. Final results and publication evidence are recorded in the Phase 2 PR.

Phase 2 implementation is complete in [PR #100](https://github.com/kkieren999/RollFlow/pull/100), with publication gated on the full regression workflow. Phase 3 follows Phase 2 with Attendance, Student Movements, Classroom Management and Student Support integration (completion recorded below). This does not claim the final Phase 6 production-readiness audit or backend authentication.


## Phase 3 implementation review

Attendance, Student Movements, Classroom Management and Student Support use shared service tabs, scoped summaries, searchable/filterable histories, accessible tables and keyboard tab navigation across both data modes. Existing forms and action handlers remain available through Overview/current workflows. Class lists download only the currently authorised rows and neutralise spreadsheet formula prefixes.

Imported Classroom Management adds allocation-checked classroom records, author/administrator note privacy, follow-up completion and saved per-teacher seating plans. Seating requires a full roster: mixed-year leadership contexts receive filtered class lists rather than another cohort's seating data. Imported attendance drafts are private to their author (administrator review excepted) and remain separate from submitted attendance; official submission clears the draft. Corrections require an administrator context or an explicit delegated correction grant and retain before/after history. Primary leadership titles remain read-only. Support follow-up tasks carry valid due dates and use existing completion/case-owner checks.

Compatible classroom, seating and draft records survive same-school reimport. Changed identities, rosters or lessons archive incompatible records. Snapshot restore rejects malformed service records. Legacy views retain existing roll, pass, referral and classroom handlers; new service views use existing record scopes. Existing legacy class plans remain in the same per-teacher store, with separate identity keys for other authorised classroom roles.

Regression coverage: `tests/phase3.cjs` exercises ownership, inactive/future/foreign-record rejection, drafts versus official marks, corrections, mixed cohorts, note exclusion, delegation revocation, seating validation, task deadlines, snapshot restore/reimport and CSV safety. `tests/phase3-browser.cjs` exercises imported recording, seating, tasks, pass returns, drafts/submission, administrator/delegated corrections and privacy, plus service review across all 13 training identities and responsive themes. Publication remains gated on the full regression workflows; the implementation PR records final results.

Phase 3 implementation is complete in [PR #102](https://github.com/kkieren999/RollFlow/pull/102), subject to the full release checks recorded there. Private attendance drafts are hidden from primary/delegated read-only leadership, unsupported support tabs are omitted, and pending lessons remain outside the missing-roll count until the attendance grace window. The next implementation phase is Phase 4: role dashboards, Relief & Workforce, Alerts & Notices and Reports & Analytics. Public browser-local simulation limitations remain unchanged.

## Phase 4 operations implementation

Role dashboards add current-scope attention queues and operational summaries. Teacher dashboards remain distinct from Daily Schedule; imported primary leadership and delegated contexts are never combined. Existing administrator command-centre workflows remain available.

Relief & Workforce adds filtered allocation, availability, absence, uncovered-lesson and history reviews. Training supervision duties retain their existing workflows. Imported workforce uses the existing timetable overlay, absence and cover checks; primary leadership remains read-only and delegated changes still require explicit grants. Imported external bookings and supervision duties are not inferred from timetable availability.

Alerts & Notices combines current operational alerts with dated fictional notices. Only the fictional administrator publishes or withdraws notices. Notices may target all staff or named recipients; staff views omit audience lists and other users’ acknowledgement details. Acknowledging never resolves the underlying condition or sends an external notification. Delegated alert acknowledgements remain separate from primary and teaching contexts. Notice records are validated on snapshot restore and archived on an incompatible reimport.

Reports & Analytics provides scoped attendance, student attendance, workforce and support summaries with filtered CSV downloads. Imported department and year reports use the selected subject/cohort, including mixed-year class mark filtering. Business reports contain operational figures only. Reports exclude private notes, case histories and correction reasons; no submitted marks displays “Not recorded”. Training attendance includes explicitly fictional history and local submissions. Imported student attendance uses the selected report date; class/workforce reports include all imported dates and support explicit date filtering.

Verification adds `tests/phase4.cjs` and `tests/phase4-browser.cjs` to both release gates. Coverage includes 13 training identities, six imported primary roles, a separate delegated context, recipient-only notices, persistent acknowledgements, reports and CSV, keyboard tabs, responsive themes, and the existing regression suites. Final test and publication results are recorded in [PR #103](https://github.com/kkieren999/RollFlow/pull/103). Phase 4 implementation is complete, subject to those release gates. Phase 5 follows with administration/system workspace integration and imported-school gaps.

## Phase 5 system integration

Administration now uses shared searchable review tabs for Account Management, Roles & Permissions, Audit & Activity, Timetable Management, the Import Centre and Settings. Existing legacy editors, the imported setup wizard, leadership and delegated-grant forms remain the operational workflows. Imported Settings and Audit are connected administrator views; they never fall back to legacy records.

Imported account lifecycle actions require an explicit administrator context and reason. Deactivation keeps submitted attendance/history, disables effective staff scopes, releases unresolved case ownership and cancels unused current/future cover. Reactivation preserves the prior first-sign-in state and does not reclaim released cases. Settings update alert thresholds and movement destinations atomically; appearance stays personal and source school/year changes stay in the reviewed publication process. Snapshot backup and validated restore are available from Settings.

Imported publications now record source dataset counts and retained/archived roll counts. System activity starts at this release and records metadata rather than private support notes, correction reasons or passwords. Activity review includes existing permission, leadership and attendance-correction histories. Current-school filters exclude a previous school's events; snapshots preserve history across replacement. Storage is bounded to the latest 5,000 system events and 200 publications. This remains browser-local demonstration history, not a tamper-resistant audit system.

Timetable Management reviews imported allocations, period times, rooms and up to 2,000 overlap pairs, and links to the actual source-publication workflow. Source changes use validated reimport rather than rewriting historical lesson identities. Legacy timetable versions and editing workflows remain available. Independent imported context previews describe each teaching, primary and delegated responsibility separately; no union grants are introduced.

Verification: `tests/phase5.cjs` covers administrator-only reads/writes, lifecycle and operational retention, settings atomicity, history privacy, publication/restore/reimport compatibility and conflict bounds. `tests/phase5-browser.cjs` covers system routes, existing editors, snapshot recovery, cross-tab revocation, denied staff forms, CSV review, responsive themes and account navigation. Phase 5 implementation is complete in [PR #104](https://github.com/kkieren999/RollFlow/pull/104), subject to the full regression and publication gates recorded there. Phase 6 is the final account-by-account, responsive, accessibility, performance and release review.

## Phase 6 final review

The final cross-phase review is defined in [PHASE6_RELEASE_REVIEW.md](PHASE6_RELEASE_REVIEW.md). It covers all training identities, imported primary/delegated contexts, keyboard focus and semantic contracts, sampled contrast, responsive light/dark presentation, representative large-school read performance and exact public-bundle release verification. All prior regression suites remain required. Publication now reuses the complete parallel verification matrix and runs a final stamped-bundle/subpath smoke check before deployment.

All six implementation milestones were delivered; full original-prompt acceptance remains open. The final review passed all 19 regression suites, with 380 targeted page checks and 1,953 contrast samples reporting no findings. Final merged-build publication and live verification are recorded in [PR #105](https://github.com/kkieren999/RollFlow/pull/105). It does not change the fictional browser-local operating boundary or claim production security/accessibility certification.
