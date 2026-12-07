# Original brief acceptance and remaining implementation

The six earlier phases were implementation milestones. They did not fulfil every original requirement. Their passing regression suites establish tested behaviour, not full specification acceptance.

## Current supported acceptance

Subsequent user amendment: Teacher/Teacher Aide navigation now starts at Daily Schedule, omits Dashboard and uses a single schedule section. See [docs/DAILY_SCHEDULE_SIMPLIFICATION.md](docs/DAILY_SCHEDULE_SIMPLIFICATION.md) for the requested change, superseded tab requirements, verification and the proposed future layout.

The final supported-work release is documented in [docs/FINAL_SUPPORTED_ACCEPTANCE.md](docs/FINAL_SUPPORTED_ACCEPTANCE.md) and PR #119. All 735 original requirement rows now have a reviewed disposition: 703 Complete within supported/conditional scope, 32 explicitly Partial, and 0 Verify. This replaces the earlier unreviewed inventory; it does not claim the 32 source/model limitations are implemented. The permission inventory remains in PLATFORM_MODERNISATION.md.

This final increment adds imported responsibility-scoped header notifications, optional recorded roster portraits, progressive large rosters and paged pre-publication previews of students/classes/lessons. All previous suites remain required, with a final-supported gate for 30 total. Screenshot review, exact stamped bundle checks, publication and the changed workflows on the actual live origin are required for release completion. Final evidence is recorded in PR #119.

After those release gates pass, no further supported-modernisation build is scheduled in this plan. Extending the itemised source/data models and production Windows/intranet installation, server authentication/shared storage or external notification delivery are separate decisions and projects.

The [original brief](docs/ORIGINAL_MODERNISATION_BRIEF.md) is preserved with a [requirement-by-requirement ledger](docs/MODERNISATION_REQUIREMENTS.json). Each prose requirement, list item and relevant table row has a stable ID, source context and explicit status. Section metadata identifies the owning increment and existing code to review. Verify does not mean Complete. Conditional exclusions need a reason grounded in the brief and data model.

## Delivery order

| Increment | Scope | Status |
|---|---|---|
| R1 | Requirements inventory, truthful documentation, navigation and context preservation | Requirement ledger created; existing canonical route/alias gates retained. Finder state and contextual return paths extended in the first completion batch. Wider route/tab acceptance remains tracked per requirement. |
| R2 | Staff/student/class shared profiles | First completion batch: scoped workforce, movement/support metadata and activity views; class resource filters and deliberate browse summaries; classroom/seating/enrolment entry points; scoped CSV and print support. Verification evidence is recorded in its PR. |
| R3 | Daily Schedule and Master Timetable parity | Resource views, class/resource filters, density, visible-scope conflict and current/upcoming indicators, relief/room overlays, expandable details, profile return paths and personal duties/outstanding views implemented. Candidate model/browser/role/theme verification passed in PR #110; source limits below apply. |
| R4 | Student services | Combined attendance range/cohort/resource filters, eligible-record rates, trends/thresholds/drill-down, movement filters/elapsed/issuer metadata, scoped profile returns and existing classroom-to-support/case transitions implemented; candidate verification passed in PR #111; final release evidence is recorded there. |
| R5 | Dashboards, workforce and alerts | Published in PR #112/113; final Pages run 47404446837 passed all 24 suites. Actionable metrics, scoped record search, quick access, workload indicators and exact alert links are live. Source limits remain below. |
| R6 | Reports and analytics | Published in PR #114; Pages run 47461865450 passed all 25 suites. Date ranges, trends, comparison values, drill-down, filtered CSV and print context are live. R8 adds comparison charts and progressive rendering/print-scope corrections. |
| R7 | Administration and system | Published in PR #115; Pages run 47463393595 passed all 26 suites. Account/activity review, matrix/boundaries, leadership coverage/history/editor context, structured audit filters and settings availability are live. Source-model exclusions remain explicit. |
| R8 | Final original-prompt acceptance | Initial menu audit and subsequent editor/keyboard improvements are published. The final supported acceptance in PR #119 reconciles all 735 original rows: 703 supported/conditional Complete and 32 explicit Partial, with no Verify rows. See docs/FINAL_SUPPORTED_ACCEPTANCE.md for evidence, release gates and source/model exclusions. This is scoped acceptance, not full original-brief or production sign-off. |

## First completion batch

Subsequent keyboard/navigation acceptance: service tabs now share click/arrow transitions, including pagination reset, destination searches and selected seating classes. Training adds Skip to workspace; imported pages reuse their existing shortcut. See [docs/NAVIGATION_ACCEPTANCE.md](docs/NAVIGATION_ACCEPTANCE.md). A dedicated browser gate checks draft preservation, focus, mobile menu containment and snapshot immutability, alongside all 28 previous suites. Requirement-level acceptance remains open pending individual evidence reconciliation.

Subsequent editor cleanup: Timetable Management, OneSchool Import Centre (including unpublished setup), Settings and shared account/permission/leadership forms now use the editor presentation described in [docs/EDITOR_UI_CLEANUP.md](docs/EDITOR_UI_CLEANUP.md). Existing handlers and source-model limits remain. The release PR records its 28-suite verification and publication; original-spec Verify/Partial rows are not changed by a presentation update.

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

## Student services completion batch (R4)

Attendance adds combined date ranges, year/subject/class/student filters, scoped daily/class/student summaries, an in-session 1–100% review threshold and below-threshold queue, daily trends and links to underlying rolls. Percentages count actual eligible Present/Late/Absent marks; Late counts as present. Missing, pending, contradictory and unrecorded marks do not become absences. Imported expected rolls use dated lessons; training expectations follow the supported recurring timetable for the recorded semester, with enrolment-valid submitted history. Drafts, assistance approvals, reason-required corrections and authority checks continue using the original workflows. The review threshold is not a persistent school alert setting.

Movement reviews add date range, student, class, destination and issuer filters; recorded class/issuer, elapsed duration and overdue flags; existing authorised return actions; and student profiles with a return to the same filters. Missing historical timestamps/issuers are explicitly not recorded. No expected return time is invented, and existing destination history is not rewritten.

Classroom records link to new referral/follow-up preparation with the selected authorised student. No classroom note is copied into a confidential support request. Imported case work opens the selected authorised existing case, with its existing owner/assignment/intervention/resolution controls and history visibility. Assigned/overdue support queues, owner/priority filters, safe student-profile returns and printing of displayed scoped class lists complete supported transitions. Existing author, cohort, delegated expiry/revocation and full-roster seating protections remain in force. Training support retains its existing module/wizard model; it does not acquire imported case-owner semantics.

A separate faculty map, expected pass-return field, general administrator classroom-action configuration and response dictionaries are not supplied by the imported model. Those original-brief rows remain partial where applicable. No production authentication, cross-device database, external notification or new confidential-data store is introduced.

Verification: `tests/student-services-completion.cjs` and `tests/student-services-completion-browser.cjs` are required alongside all 22 previous suites. Candidate e7992c9902f59f505cf4e58a8bf529451e1fd0a0 passed all 23 suites in run 47258202225, plus both standalone workflows. The final PR records release verification and publication evidence. Movement columns preserve readable dates/identifiers with horizontal scrolling, display timestamps in Brisbane time, and read the original training departedISO/returnedISO fields; future training passes record their issuing identity without changing older history.

## Dashboard, workforce and alerts completion batch (R5)

Role dashboards now use the shared operations review to provide clickable metrics, authorised student/class/staff/room search and quick access to relevant workspaces. Search projections contain only records already in the active teaching, leadership or delegated scope. Dashboard and alert queues link to the underlying attendance roll, uncovered lesson, movement pass or support case where that issue remains active; stale or out-of-scope issue links are rejected. Existing administrator command-centre behaviour is retained.

Relief & Workforce adds daily own/relief/total load indicators for imported staff and scoped operational-record load indicators for the training model. Existing absence, cover eligibility, conflict and history rules remain authoritative; the new indicators do not grant allocation authority or infer external bookings. Imported supervision duties and external availability remain unavailable because those source records are not supplied.

Alerts & Notices adds category and date review controls, actionable metrics, category metadata and exact issue review links while retaining independent acknowledgement semantics. Acknowledgement still does not resolve the underlying condition, reveal confidential notes or imply email/SMS delivery. System activity remains in Audit & Activity rather than being duplicated as fictional live notifications.

Verification: `tests/operations-completion.cjs` and `tests/operations-completion-browser.cjs` are required alongside the prior 23 suites. The data suite covers scope isolation, actionable metric parity, workload fields, category filtering, confidentiality and immutable projections. The browser suite covers imported and training dashboards, authorised search, exact issue transitions, responsive layout and workforce presentation. Final candidate, CI run and publication evidence are recorded in the release PR.
