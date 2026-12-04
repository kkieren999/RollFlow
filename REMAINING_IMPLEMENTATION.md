# Original brief acceptance and remaining implementation

The six earlier phases were implementation milestones. They did not fulfil every original requirement. Their passing regression suites establish tested behaviour, not full specification acceptance.

The [original brief](docs/ORIGINAL_MODERNISATION_BRIEF.md) is preserved with a [requirement-by-requirement ledger](docs/MODERNISATION_REQUIREMENTS.json). Each prose requirement, list item and relevant table row has a stable ID, source context and explicit status. Section metadata identifies the owning increment and existing code to review. Verify does not mean Complete. Conditional exclusions need a reason grounded in the brief and data model.

## Delivery order

| Increment | Scope | Status |
|---|---|---|
| R1 | Requirements inventory, truthful documentation, navigation and context preservation | Requirement ledger created; existing canonical route/alias gates retained. Finder state and contextual return paths extended in the first completion batch. Wider route/tab acceptance remains tracked per requirement. |
| R2 | Staff/student/class shared profiles | First completion batch: scoped workforce, movement/support metadata and activity views; class resource filters and deliberate browse summaries; classroom/seating/enrolment entry points; scoped CSV and print support. Verification evidence is recorded in its PR. |
| R3 | Daily Schedule and Master Timetable parity | Resource views, class/resource filters, density, visible-scope conflict and current/upcoming indicators, relief/room overlays, expandable details, profile return paths and personal duties/outstanding views implemented. Candidate model/browser/role/theme verification passed in PR #110; source limits below apply. |
| R4 | Student services | Richer attendance filters/trends/thresholds, movement controls and complete classroom/support transitions remain. |
| R5 | Dashboards, workforce and alerts | Filtered metric links, authorised dashboard search, workload indicators and exact issue/category links remain. |
| R6 | Reports and analytics | Date ranges, trends, comparisons, drill-down and print parity remain. |
| R7 | Administration and system | Full account/permission/leadership/audit/settings acceptance remains. |
| R8 | Final original-prompt acceptance | Resolve each ledger row, review role/data-mode coverage, regression tests, responsive themes and exact live publication. |

## First completion batch

Shared staff profiles add recorded workforce information only when the current context already has workforce authority. Account controls remain administrator-only. Shared student profiles add available movement/support metadata and recorded activity within existing scopes. Notes and correction reasons are excluded. Preferred names and recorded enrolment status are retained without inventing absent source fields.

Class Management adds My Classes and Accessible Classes browse counts, recorded active status where available, teacher/room/day/period filters, current Enrolments, and authorised links to existing classroom and seating workflows. Mixed-cohort seating remains unavailable when the complete roster is outside the current scope. Class-list CSV uses the classroom-authorised roster intersected with directory access and neutralises spreadsheet formulas. Print layout uses the selected class profile. Existing administrative enrolment editors and source-managed imported membership publication remain the writing workflows.

Profile links carry the selected student/class into the operational review and provide a return to the source profile. Finder filters survive profile back navigation and ordinary workspace navigation within the same identity. Identity, school, role and delegated-context invalidation still clears access-sensitive state.

Relevant code: school-workspaces.js, staff-finder.js, index.html and school-sandbox.js. Tests: tests/people-completion.cjs and tests/people-completion-browser.cjs, required in a dedicated people-completion CI suite, alongside every previous suite. The PR records actual CI, screenshot and publication results. Features remain pending release verification until those gates pass.

## Supported limits

Imported subject is the available faculty-like grouping; a separate faculty field is not invented. Imported membership history, enrolment active status and external employment details are shown only when present. Unsupported imported edits remain source-managed. Dedicated profile sections may link to the existing operational tool instead of duplicating its storage/forms.

The original brief preserves a fictional browser-local demonstration. Backend authentication, shared/cross-device storage, external email/SMS and tamper-proof audit are outside this acceptance plan. These limits do not excuse missing supported UI behaviour.

## Candidate review evidence

PR #106 tracks the first completion batch. The dedicated people-completion suite passed on candidate b089f09000ea0c2444f5904af3012a8664f379c2 in run 47199905614. Its screenshots were reviewed at 1440, 820 and 390 pixels. The final revision adds explicit light/dark captures and updates the older Staff Finder check to retain searches on return while continuing to reject automatic full-directory display on an empty finder. All 19 previous suites plus the new suite are required before publication. Complete ledger rows identify supported behaviour with candidate test evidence; all remaining Verify/Partial rows stay open. The PR records final merged-build and live publication evidence.

## Schedule and timetable completion batch (R3)

The shared viewing workspace offers School Timetable, Year Level, Staff, Classes and Rooms views over the same authorised dated lessons. Class, subject, year, staff, room and period filters combine with text search; matching words are highlighted safely. Compact and comfortable modes share day/week navigation. Lesson details include current/effective staff, original staff, available authorised student counts and links to existing class/staff profiles. Back links retain the selected timetable date, resource view, density and filters. Conflicts are interval overlaps within the currently visible scope; absence of a flag does not establish school-wide availability. Editing remains in Timetable Management.

Legacy training schedules retain their existing day/week layouts, teaching/relief/supervision actions, saved rolls, room changes, notices and date controls. My Duties and Outstanding Attendance filter the same dated cards; expandable details link to the authorised class and classroom workspace. Imported schedules show submitted/draft state, effective relief ownership and only the student's authorised cohort count. Existing roll actions resume the existing draft/roll workflow, with fresh ownership validation.

Imported reports contain no duty roster, event/exception feed, temporary room-change overlay or independent faculty mapping. Their UI states that duties/events are not supplied; source rooms, dated lessons and subject grouping remain authoritative. Training duties, events and room overlays continue using their existing stores. These source-specific limits do not invent allocations or transfer attendance authority to an aide or a leadership context. Original-prompt acceptance remains tracked in the ledger; no claim of production readiness is made.

Tests: `tests/schedule-parity.cjs` and `tests/schedule-parity-browser.cjs`, alongside all 21 existing required suites including navigation performance. Browser evidence covers role scope, resource/density controls, profile returns, original roll actions, snapshot immutability and 390/820/1440 light/dark review. Candidate 6df446411ae1bcb93df0d44118b152171f0484a6 passed all 22 suites in run 47253594920. The final PR records release verification and publication results.
