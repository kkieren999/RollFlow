## Original brief acceptance

The six implementation phases do not establish completion of every requirement in the original brief. [Remaining work](REMAINING_IMPLEMENTATION.md) and the [requirement ledger](docs/MODERNISATION_REQUIREMENTS.json) track the actual follow-up acceptance.

# RollFlow — Teacher Edition

## RollFlow 4.0 RC2

See [RC2 release notes](RELEASE_NOTES_4.0_RC2.md) and the [RC1 baseline](RELEASE_NOTES_4.0_RC1.md). This consolidated candidate is for fictional use only. The RC2 verification workflow builds a review-only static artifact without deploying. Production Pages publication still requires the main-only workflow; do not merge before explicit deployment approval.

Platform modernisation phases, current permission inventory and continuation checklist: [PLATFORM_MODERNISATION.md](PLATFORM_MODERNISATION.md).

## School environments in the Setup Wizard

Sign in as the fictional administrator and open **OneSchool Import Centre → Open School Setup Wizard**. Choose a school type and either load its fictional example or validate the three fictional source reports. Review the attendance period mapping and operating calendar, then publish and activate the staff who need access. **Finish setup and open dashboard** returns to the standard RollFlow dashboard. Staff sign in as usual. Administrators can reopen the wizard and select **Configure the published school** to schedule changes from a future date.

After setup, **OneSchool Import Centre** shows the active snapshot, dated timetable coverage and publication history. Choose **Start new import** to update the current school with the same three reports. RollFlow keeps the active snapshot in use until publication. Resolve report errors, then review the actual student changes and the rolls that will be retained or archived. A changed timetable that requires new attendance mappings can be reviewed in **School Setup Wizard**. The masked timetable importer and the Setup Wizard are available under **School setup and training tools**.

| School type | Attendance configured from the imported timetable |
| --- | --- |
| Primary | Morning and pre-afternoon rolls, with optional additional rolls. |
| Secondary | Start-of-day or form roll and a subject roll for each remaining lesson. |
| P–12 | Independent period mappings for Prep–Year 6 and Years 7–12 in the same school. |
| Special | Morning and pre-afternoon rolls, with individual arrangements documented by date, student, period and approval reference. |
| Distance education | Local verification instructions and mapped evidence periods, such as scheduled participation and assigned-work checks. |

The timetable and class memberships supply the dated rolls. The wizard checks for missing or duplicate required rolls among scheduled students. Extra sessions can be mapped when they exist in the imported timetable. The wizard accepts operating days, hours, roll deadlines and dated non-school exceptions. Individual arrangements allow an authorised administrator to exclude fictional students from specified rolls and keep their class membership. The approval reference records the local decision. RollFlow does not approve an arrangement.

Published settings use the existing browser-local school snapshot and backup. New effective dates preserve the attendance expectations and certification of earlier rolls. Existing demonstration snapshots with no attendance configuration continue to use their current timetable behaviour. The imported Attendance workspace reuses the simulated OneSchool transfer controls and reviews expected rolls for the configured day. Practice records are separate from actual demo-day decisions. OneSchool remains the official attendance record. Department validation, approved data handling and an approved integration are required before real use.

The five configured example schools are covered by `node tests/school-configuration-browser.cjs`. The scenarios confirm the wizard-to-dashboard handoff in the main portal, concurrent P–12 cohorts, scheduled configuration changes, role-scoped roll marking, individual arrangements, non-school days, and simulated transfer review and failed-record retry. The test uses the existing fictional school browser test setup.

[Queensland Department of Education roll-marking procedure](https://ppr.qed.qld.gov.au/pp/roll-marking-in-state-schools-procedure)

## P3.5 — Additional scoped roles and delegated permissions

In the imported administrator workspace, System → Roles & Permissions manages additional leadership role assignments for active imported staff. Each assignment has a role, an explicit subject or year scope where applicable, a Brisbane start date, an optional inclusive expiry date, and independently selected management permissions within a fixed role ceiling. No selected management grants means read-only. Assignments may be edited or revoked; overlapping assignments for the same role and scope are rejected. Staff who have completed first sign-in can enter Delegated workspaces and switch among their currently active assignments. Grants and scopes never combine across selected roles. The existing primary leadership assignment and teaching workspace remain independent and retain their prior behavior.

Additional role workspaces show scoped timetable, student, attendance, movement, support and workforce summaries according to the role. Five optional grants enable delegated correction of submitted rolls (only marks belonging to the selected scope, reason required, original recording receipt retained), relief allocation and cancellation (subject or whole-school as applicable), full-day absence management (whole-school only), returning scoped open movements, and assigning support referrals to eligible existing primary leadership case owners (Principal/Deputy only). All delegated writes pass the same action-level role/scope/expiry check before invoking the existing operational validations. Delegated roles do not confer support case ownership themselves, confidential notes, general administrator access, import rights or permission administration.

Assignment creation, updates, revocation and successful delegated actions record an actor, timestamp and assignment identifier in the fictional snapshot audit history. Compatible reimports preserve valid additional assignments and history; incompatible assignments are archived. Revoked and expired assignments cannot authorize new actions. Open delegated windows refresh on storage changes; time expiry is rechecked on render and every delegated action. A stale visible form cannot authorize an expired assignment.

This is a browser-local demonstration of role-based access patterns, **not secure RBAC**. Direct administrator sandbox views and local storage remain accessible, and client-side time can be changed. Existing primary leadership permissions are not governed by the new per-assignment grant matrix. Additional role alert acknowledgement and case-owner integration, immutable server-side audit, secure authentication and protected backend authorization remain outside this implementation. Use only fictional data.

## P3.4 — Imported operational alerts

The published fictional school has a central notification centre at Operations → Operational Alerts. Imported teachers and leadership identities have an Alerts section in their respective workspaces. Alerts are derived from existing dated lessons, attendance, relief assignments, movements and support cases; they do not create a second operational record. Administrators see school-wide conditions; teachers see their own allocated overdue rolls, issued open movements and own in-scope referrals. Leadership alerts follow existing section and cohort restrictions. Alert messages do not include confidential referral/intervention notes.

Default thresholds use Brisbane time: attendance 15 minutes after lesson start, uncovered lessons 60 minutes before start, open movements 15 minutes after departure, unassigned referrals 24 hours after creation, and a seven-calendar-day attendance/cover lookback (including today). Urgent/escalated unresolved referrals are immediate; follow-ups become overdue the day after the due date. Administrators can edit the five numeric thresholds within validated ranges. Alert lists recalculate on navigation, manual refresh and relevant changes in another browser window; there is no background service or push/email/SMS notification.

Acknowledgement is stored for each fictional staff identity and workspace (and separately for the administrator), not globally. It does not close the underlying condition. When the source is addressed or the rule no longer applies, the alert leaves the active list. Changed condition signatures invalidate relevant acknowledgements; cover cancellation and reallocation are handled without masking recurring cover gaps. Compatible school reimports preserve settings but archive acknowledgements to avoid hiding newly imported issues. Different schools get defaults. This is an active-condition monitor, not a durable incident-resolution log; expired and resolved conditions are not separately retained as alerts. The snapshot retains the latest acknowledgement per actor/workspace/alert and archives those on republication.

All records remain fictional and browser-local. Role scope is simulated, not secure access control; real student or staff data must not be used. No real-time background monitoring or external safeguarding notifications.

## P3.3 — Imported student support cases

Teachers can create referrals for their assigned fictional students with Routine, Priority or Urgent priority and a follow-up date. Existing observations and simple follow-ups retain the original workflow; older referrals remain readable as referred or resolved cases. Administrators and scoped Principal/Deputy identities can allocate or reallocate eligible case owners (Principal, Deputy or in-scope Year Level Coordinator). Owners record interventions, schedule follow-ups, escalate or resolve after at least one recorded intervention. Reporting teachers can escalate their own active referrals and see status, but not the case owner's intervention notes. Other eligible leaders see in-scope summaries, not confidential notes. HOD, Business Manager and Administration Officer leadership views do not expose case records. Leadership case management is a limited exception to the earlier read-only dashboard design.

The case history records authors, timestamps, ownership changes, interventions, follow-up plans, escalation reasons and resolution outcomes. Escalation marks urgency only, with no external notification. Unassigned, open, overdue and escalated counts are visible within the current workspace scope. Incompatible role changes release active ownership; compatible reimports retain cases and invalid owners are released with an audit event. Records from incompatible schools or identities are archived in the existing JSON snapshot. Resolved cases cannot be modified through case actions.

These are fictional browser-local workflows, not a secure student safeguarding system. Direct administrator sandbox views and local storage are not access-controlled; never import real student records or sensitive notes. External notifications, protected backend storage and secure authentication remain outside this fictional demonstration. Imported primary leadership and separate, scoped temporary delegation are implemented; guidance/support access remains limited to the model’s existing authorised contexts.

## P3.2 — Imported leadership dashboards

The administrator can assign one additional leadership role to an active imported staff identity under System → Leadership Assignments. Principal and Deputy Principal see school-wide attendance, student directory, support status, movements, timetable and workforce. Head of Department sees an explicitly selected imported subject's classes, enrolled students, attendance and workforce/timetable; no faculty mapping is inferred. Year Level Coordinator sees students of the selected enrolment year and their classes, attendance, movements and support status; mixed-year attendance totals include only marks belonging to that year. Business Manager sees workforce and timetable only. Administration Officer sees school-wide directory, attendance, movements, timetable and workforce, but not support. Support summaries omit note text for all leaders. Leadership sections are read-only and separate from the staff member's existing teaching permissions.

Role assignments and changes are recorded in the published fictional snapshot. Same-school reimports retain compatible staff assignments and valid scopes; incompatible assignments are archived. Read-only leader windows refresh after storage changes; revoked assignments or replaced identities require sign-in again. The model is a client-side fictional rehearsal, not production-grade access control: the browser-local snapshot and direct administrator sandbox views are not secured. Multiple leadership roles, explicit faculty mappings, write delegation and protected backend authentication remain later work.

## P3.1 — Imported relief and workforce management

In the published fictional school administrator workspace, Operations → Relief & Workforce opens a date-specific workforce overview. Record a full-day absence for an active staff member, review pending lessons needing cover (including lessons with missing staff identities), and assign an active imported staff member without an overlapping teaching or relief allocation. Availability is based on the imported teaching timetable only; duty rosters, qualifications, external relief booking, part-day absences and other commitments must be checked separately. A candidate who has not completed simulated first sign-in must do so before taking a roll.

Coverage is an overlay on the existing lesson, not a new lesson or a timetable rewrite. The relief teacher's schedule, roster and attendance/movement permissions follow the active assignment. Submitted attendance is recorded against the original lesson key with the actual staff ID, timestamp and relief flag. A submitted roll or movement history prevents cancellation of its cover; historical days are read-only for absence/allocation changes. Cancel unused cover before restoring an absent staff member. Cancelled records remain in the snapshot history. Compatible same-school reimports preserve workforce overlays only when the entire affected day and involved staff identities match; otherwise those overlays are archived. Compatible attendance retains the actual recording staff identity even when a workforce overlay is archived.

This is a browser-local fictional school rehearsal, not a production workforce allocation or authorisation system. Scope checks are client-side and not secure authentication. Legacy Rivergum identities remain separate. Full workflow parity and staff delegation remain later work.

## P2 — Imported workspace presentation

The public login distinguishes the published fictional school from the legacy Rivergum training identities. Imported administrator pages show the published school name and pass the selected theme to embedded views. The imported staff workspace includes a selected-day summary, roll states, clear lesson context, accessible navigation and responsive light/dark styling. The standalone sandbox saves only its local theme preference; no additional data is sent off-device. Production Pages packaging stamps the full source Git SHA in the two HTML entry points; the visible build label shows the first 12 characters. Unpackaged source is explicitly labelled Development build. This is a build identifier, not a formal version release or evidence of deployment.

Browser assertions cover imported school branding, build label, keyboard semantics, touch-sized navigation and viewport geometry at 390, 820 and 1440 CSS pixels. Visual review and CI verification remain required before release. Legacy and imported workspaces still have different feature coverage.

## P1 — Imported-school reliability and usability

Academic-year validation requires all dated timetable lessons to belong to the selected calendar year (2000–2099). The built-in example always uses 2026. The CSV directory accepts Prep–Year 12; the native SM110 reader's original workbook-specific constraints still apply. Timetable parsing accepts up to 50,000 records, with unchanged 2,500 student, 75,000 membership and 12 MB input-file limits. Browser storage capacity is a separate constraint; an oversized snapshot can still fail to save safely. The regression fixture processes 20,003 lessons, not a complete 50,000-row browser publication benchmark.

Imported directory, timetable and attendance tables are paginated. Staff schedules select a specific date. Movement day review derives sessions from the imported timetable and preserves recorded movements without inventing attendance. Legacy Rivergum's fixed movement template is unchanged. Roster indexing reduces repeated processing. Full browser verification and maximum-capacity performance testing remain release gates.

## P0.4 — Connected imported-school workspace

The published fictional school snapshot is now the shared source for imported staff and administrator directories, timetable, attendance summaries, student movements, destination settings and student support records. Imported staff use the imported-staff sign-in and can search students from their allocated classes, mark their dated lessons, issue passes for allocated lessons on the current Brisbane date and record observations, follow-ups or referrals. The administrator sees those same records and can return passes or complete support records. Same-school reimports retain compatible operations and matching staff activation/rehearsal flags; incompatible operations are archived in the snapshot rather than reassigned to another school. The archive is included in the existing JSON export; clearing browser data still deletes local records.

Legacy Rivergum identities remain an explicitly separate fictional training workspace; they are not mapped to imported staff by name. The administrator's connected mode no longer silently falls back to legacy operational records for unsupported modules. Imported identities now support scoped leadership/delegation, workforce/relief allocation, classroom records, drafts and seating plans. Protected backend authentication and full legacy feature parity are not supplied. See the original-requirement ledger and remaining-work record for precise acceptance status. Imported support and movement views are browser-local simulations, not secure authorisation or cross-device synchronisation. Stale write views require reload rather than overwriting a newer snapshot. No real school data.

## P0.3 — Period-specific attendance (public fictional workspace)

New teacher and shared-workspace submissions use `YYYY-MM-DD|CLASS_CODE|PERIOD` (normalised numeric periods, or `ROLL` for care/home group). Each authorised scheduled lesson has its own receipt, including repeated classes on one date. Existing day/class records remain readable; an explicit historical receipt period takes precedence, otherwise a single matching scheduled period may resolve the old key. Local rolls are migrated only when the target is unambiguous and empty; a failed write restores the prior data. Ambiguous historical day-only records are retained, not copied to several lessons. They count once in historical totals when no period-specific receipt exists for that date/class; when precise receipts exist, the unresolved day record is excluded from totals to avoid double counting. History/export retains legacy records and identifies unknown periods. Inferred periods depend on the available fictional timetable, not an immutable historical timetable snapshot.

The imported school sandbox already keys attendance by individual lesson. Its separate storage and full cross-module unification remain P0.4 work. This is a browser-local training implementation, not a production database migration.

## Working fictional school sandbox

**P0 attendance integrity:** Imported teacher rolls cannot be marked for future Brisbane dates. Reimporting the same fictional school and academic year retains attendance only when the complete lesson key and enrolled roster match exactly. Unmatched records (including changed lessons, changed rosters or a different school/year) are retained in `archivedAttendance` in the local JSON snapshot, not merged into another school's current rolls. Archive counts appear in Attendance Overview. Failed roll validation retains selections for correction. This is browser-local preservation, not a production database migration or recovery system; explicitly clearing the sandbox or browser storage still removes its local records.


Sign in to the public training website as admin/admin and open OneSchool Import Centre. The working wizard is embedded in the main website, with school details, three report uploads, dates/period review, reconciliation and publication, staff activation, and rehearsal. After publishing, the main admin dashboard, staff, students, classes, timetable/master and attendance pages display the same imported browser-local school instead of legacy fixtures. Other legacy modules remain separate. Imported teachers enter through the main login screen's imported-staff link. A full-screen wizard and fictional JSON snapshot export are available. Upload three fictional reports (original SM110 XLSX or four-column CSV equivalent, exact 15-column timetable export, exact two-column ExportStudentClass), or load the complete example. Normal fictional staff/student/class identifiers are accepted without a DEMO- prefix. Identifiers are matched case-insensitively, leading zeros are preserved, and Staff_MISID is ignored and never stored. Identifiers may include embedded spaces, slashes and punctuation; blank staff IDs/codes and incomplete names are handled without inventing accounts. Unassigned lessons and classes without rosters are reported for review. Errors identify the report and data record. Student-class memberships absent from the active SM110 directory are listed for explicit exclusion review before applying; unknown class codes and a zero-match import still block. Timetable overlaps are counted and require separate review before retaining them in the fictional sandbox. Only matched memberships are stored; the excluded IDs are not persisted. Do not import real records. Review then apply the batch, bulk activate staff, rehearse first-login password change, open staff-specific timetable and save fictional class rolls. Data stays in a separate browser-local store and is not shared with the legacy demo, other devices or Windows. No real passwords are saved or authenticated; later logins are identity simulation. Optional PDF/alignment reports and full protected-app feature parity are not supported. No actual school records. Pages deployment allowlists the new files. CI checks parser and browser flow.


## Public Pages teacher demonstration login: swilliams

The **public browser-only demonstration** now accepts `swilliams / swilliams` in addition to `teacher / teacher` and `admin / admin`. The fictional Sarah Williams account has the existing timetable fixture classes `ENG071A` (Year 7 English), `ENG091B` (Year 9 English), `ENG101B` (Year 10 English) and `10BH` (Year 10B Home Group).

The two teacher demos have separate **browser-local** attendance and workspace storage keys. Signing out of Sarah Williams returns to the public login, and changing teacher reloads the demo identity to avoid sharing in-memory teacher state. This is **not real authentication**; credentials are public and any browser user can enter either identity. School planning preview and other shared fictional fixture data remain browser-local. No real school or Windows user credentials and no private PostgreSQL records are involved. GitHub Pages cannot log into or synchronise with a Windows school database.

### Recorded service visits automatically appear in the student day template

When a student is issued a pass to Toilet, Student services, School office,
Library, or another administrator-configured service in the fictional demo,
that pass is written to the existing movement log and the student's
**Care class–Period 4** day template automatically. The effective pass-writing
function now records the Brisbane departure time and the session it belongs
to; older passes are grouped using their recorded time. The template shows
the **service name, time out, return status and (when available) duration**.
Marking a pass returned also updates its template entry. No periods are
filled unless a matching service visit exists on the selected date.

Teachers can click **View in template** on any row of Movement log to select
that student and the actual date of the visit, or search by name/ID below
the log. Shortcut chips show students with visits on the selected date,
including the count. A student with no visits still has empty Care/Period
cells; outside-period visits remain visible in a separate list.

This applies to browser-local fictional demonstration records; it neither
creates student attendance marks nor imports school data. It is not a
secure cross-browser movement register or a live Windows school database.

### Searchable movement timeline — Care class through Period 4

Below **Movement log**, teachers can search the fictional student directory by
name or ID and select a student. A read-only **Student movements by period**
table shows movement departure and return details for the selected calendar
date, grouped by the time the pass was issued. The five rows are **Care class
(8:35–8:50 am)**, **Period 1 (9:00–10:10 am)**, **Period 2 (10:15–11:25 am)**,
**Period 3 (11:30 am–12:40 pm)** and **Period 4 (1:20–2:30 pm)**. Rows
without movements are left **empty**, and multiple movements within one period
are retained. Movements outside these time windows are shown separately rather
than dropped. Changing the date in the green Student Movements header updates
this view; it does not display outstanding passes from other dates.

The table uses only existing fictional demo records and browser-issued passes,
does not invent visits or attendance marks, and does not alter pass actions or
student records. This website feature is browser-local, not a centrally
authorised student movement register, and does not install itself onto Windows.

### Administrator-managed Student Movement destinations (fictional demo)

On the GitHub Pages demonstration, sign in as `admin / admin` and open
**Student Movements → Manage movement destinations**. Administrators can
add unique destinations (2–50 characters, maximum 30) and remove any
destination except the final remaining one. New student passes issued
from the teacher demo use this list instead of hardcoded choices. A
removed destination is no longer available for **new** passes, but
existing browser-issued passes and historical sample visits retain their
original destination names in movement logs and student-history filters.

The settings are saved separately under
`rollflow_demo_movement_destinations_v1` in browser localStorage, so all
demo identities in **the same browser** see the same list. Other browsers,
machines, and the installed Windows app are **not synchronised**.
The public `admin / admin` account is a fictional interface and **not
secure administrator authorisation**. Never record real school movements
or assume these browser-local settings are centrally enforced.

### Student Movements — Example 1 dashboard

The public GitHub Pages demo now uses the compact green **Student Movements**
dashboard: Currently out / Returned / Total passes counters, the existing
student search and destination selector, **Issue pass**, and a dated movement
log with student photos, duration, status, **Mark returned** and an
All / Currently out / Returned filter. It keeps demo movement records in
browser localStorage and preserves the original live-pass validation.
Past dates are for review only, not issuing new live passes.

This is **fictional demo UI**, not a production movement register. The
installed Windows app is a separate build and does **not** automatically
update when GitHub Pages is published. The V3.6.7 Windows staging branch
has a corresponding update to its bundled offline demo; its connected-school
Django timetable uses a separate interface and requires an approved Windows
build and manual upgrade. No browser movement records or credentials
synchronise between machines. Do not enter real school records.

**Example movement data (fictional):** The older auto-generated counts (6–10 visits for *every* student) have been replaced by a smaller set of completed demonstration visits for 18 selected fictional students. Four have frequent visits (10–15), six have occasional visits (3–6), and eight have just 1–2; other students have no generated history. The dates cover past 2026 school days, with a few completed examples on the latest school day. Their records appear in the normal movement log, clearly marked **Fictional sample**, and in Student Finder's movement history. No sample is an active pass. Existing passes issued in this browser remain unchanged; recognisable legacy auto-generated samples are migrated once, while custom sample history is preserved. The redundant **Daily Service Usage**, **Students Using Each Service** and **Visits to Each Service** panels have been removed from Student Movements. New passes remain browser-only and do not sync to Windows.

### Sarah Williams's fictional 2026 timetable

The browser demo generates Sarah Williams's schedule **for any selected 2026 school date**, including past school dates. It is a *fictional weekly template*, not a copy of OneSchool or a timetable synced from Windows. It repeats throughout the Queensland term dates below; there is no data upload or migration. The existing Sarah-specific local attendance and preferences are retained.

| Day | Home group 8:35–8:50 | P1 9:00–10:10 | P2 10:15–11:25 | P3 11:30–12:40 | P4 1:20–2:30 | P5 2:35–3:10 |
|---|---|---|---|---|---|---|
| Mon | 10BH · G05 | ENG071A · B14 | ENG081C · B17 | ENG091B · B14 | ENG101B · B13 | Spare |
| Tue | 10BH · G05 | ENG101C · B18 | ENG071A · B14 | ENG081C · B17 | Spare | ENG091B · B14 |
| Wed | 10BH · G05 | ENG091B · B14 | ENG101B · B13 | ENG101C · B18 | ENG081C · B17 | Spare |
| Thu | 10BH · G05 | ENG101B · B13 | ENG091B · B14 | Spare | ENG071A · B14 | ENG101C · B18 |
| Fri | 10BH · G05 | ENG081C · B17 | ENG101C · B18 | ENG071A · B14 | ENG101B · B13 | Spare |

Classes are Year 7 (\`ENG071A\`), Year 8 (\`ENG081C\`), Year 9 (\`ENG091B\`), Year 10 (\`ENG101B\` and \`ENG101C\`), and Year 10B home group (\`10BH\`). Each English class meets on four separate weekdays; no periods overlap. Spare periods appear in **My Timetable**, but have no roll to submit.

**Queensland 2026 state school terms (student dates):** 27 Jan–2 Apr, 20 Apr–26 Jun, 13 Jul–18 Sep and 6 Oct–11 Dec (see [Department of Education](https://education.qld.gov.au/about-us/calendar/term-dates)). Saturdays, Sundays, term holidays, the statewide Labour Day holiday (4 May), Brisbane's Ekka show holiday (12 Aug) and the student-free development day (4 Sep) have no scheduled lessons. Year 10 student lessons and the Year 10B home group end after **27 November 2026**; Years 7–9 lessons continue until **11 December**. The timetable is deliberately scoped to 2026, not a real school's roster.

**Teacher page navigation:** The Take Attendance page now has a clearly labeled **Back to Daily Schedule** button (which preserves the selected date), a prominent class-code/subject heading, and clearly grouped period/time/room details. The classroom picker displays the selected date's timetable, and Class Finder's detail page shows Sarah's repeating weekly periods. Past-due attendance displays the shorter label **Roll overdue**.

## V3.4.4 — Import reliability and timetable bug fixes

Browser import fingerprints are based on the original decoded CSV content, not masked timetable structure. Only the fingerprint and masked schedule are stored. Exact repeated source text reuses a version; changed source text (including row order or duplicate rows) creates a new version. Existing V3.4.2/3 versions remain intact; the first reimport under V3.4.4 may create a new version. The original file is not stored or uploaded. Use approved data only; masking is not a guarantee of anonymity.

Strict quote validation, safe date bounds (1900–2099), correct visible allocation counts, staff selection in the staff timetable, filter reset on view switching, and expiry warnings are included. Committed changes notify other open tabs in the same browser/origin; focus/visibility reloads reconcile missed notifications. In-progress imports defer refreshes. Publish a replacement before deleting any active version. Date sorting and keyboard focus have been improved. This is still a local masked timetable and not an operational attendance system.

Focused synthetic regression checks passed for both branch previews; the supplied CSV passed equivalent local structural validation (42,793 rows). Actual browser multi-tab/device testing remains unverified. The protected Django branch passed all 42 `accounts` regression tests, dependency installation, system checks and migration validation in [GitHub Actions run 44614590326](https://github.com/kkieren999/RollFlow/actions/runs/44614590326) on 20 November 2026 (Brisbane time), using development SQLite. [GitHub Pages deployment run 44614578637](https://github.com/kkieren999/RollFlow/actions/runs/44614578637) also succeeded for the static preview; independent browser testing and a private Django/PostgreSQL production deployment remain unverified.

## V3.4.3 — Usability and stability

Dashboard metrics reflect the published local imported timetable. Master Timetable now supports previous/next week, Today, first imported day, live search, year/staff/room filtering, click-to-lookup aliases, highlighted matches, expand/collapse, compact and expanded viewing, and current bell-period indicators in Brisbane time. Management tables support local sorting, live table search and 25/50/100-row pages; selected management tabs and compact/highlight preferences are remembered. The browser edition remains masked and local; attendance and individual accounts are not linked.

## V3.4.2 — Timetable publication

Open **OneSchool Import Centre** and import the original 15-column CSV (up to 20 MB / 150,000 rows). Enter a version name, confirm authorised use and replacement, and click **Import & publish timetable**. The browser edition validates and masks class, staff and room identifiers and nonstandard period labels before saving a persistent version in IndexedDB. It does not upload the CSV or save the original identities, names, subjects or MISIDs. The dates and bell times are retained. This is a local masked timetable, not a shared school database or full anonymisation guarantee. Use only data approved for this purpose. Previous versions can be reviewed, republished or removed. The former temporary import and sample publishing controls have been removed.

The Master Timetable uses the active local import and the staff timetable filter uses masked aliases; staff-account mapping and attendance remain separate. Individual accounts, original identifiers and school-wide data sharing require the [protected server installation](https://github.com/kkieren999/RollFlow/tree/v3.0-foundation). GitHub Pages cannot host the application server.

## V3.4 — OneSchool integration and advanced timetable management

Superseded by the V3.4.2 persistent masked import workflow above. The original fictional attendance fixtures remain separate from imported planning.

Timetable Management now has Overview, Lesson allocations, School periods, Rooms, Versions and Import tabs. The Versions and Import tabs link to the same review/import workflow. Manual periods and slots are separate from imported date-specific periods and allocations; publishing replaces the full imported snapshot, including its date coverage, without changing manual records.

See the [V3 development branch](https://github.com/kkieren999/RollFlow/tree/v3.0-foundation) for the full-size server importer and setup instructions.

## V3.3.1 — Master Timetable

Open **Master Timetable** immediately below My Timetable (teacher) or Timetable Management (administrator). The school-wide grid is generated from the existing fictional planning records, with weekday tabs, period columns, expandable Years 7–12, class/teacher/room search, year filtering, class details, clash flags, free-resource counts and printing. The default day is the current Brisbane weekday, or Monday on weekends. Break columns can be hidden when their period names contain Break, Recess, Lunch or Interval. Removed periods and inactive allocations are excluded. Counts are based on the full day's known active planning resources, not filtered search results.

Administrators can open a class or edit a lesson from its details. Teachers can pin a matching fictional attendance fixture as today's supervision only when the selected lesson matches today's fixture day, period and room; other planning records remain read-only. The browser-local planning preview is separate from attendance. No real school timetable data is included.

## V3.3 — Class & Timetable Management preview

Sign in with admin / admin and open Class Management or Timetable Management. The fictional planning directory starts with 34 classes and 34 recurring lesson slots. Create/edit classes, select a primary teacher, manage dated student enrolments, schedule lessons, manage rooms and periods, archive slots, and import timetable CSV. Existing sample teachers without a matching staff account retain their fixture display names. New allocations require an active fictional teacher account. Teacher / teacher can view the automatically filtered planning timetable under My Timetable → View planned timetable.

CSV header: `class_code,teacher_username,room_code,weekday,period_code`. Weekdays use 1–5. All references must already exist; conflicting teacher/class/room slots are rejected. Import up to 500 rows below 250 KB. New entries are checked for clashes; original fixture inconsistencies are not silently rewritten. School periods seed the existing RollFlow schedule. No term calendars, student-level clashes, or actual roll records are managed by this release.

Public planning data is browser-local and strictly fictional. Roll marking still reads the original fixture data, separate from planning changes. The database-backed version is on the [V3 development branch](https://github.com/kkieren999/RollFlow/tree/v3.0-foundation).

## V3.2 — Student Management preview

Sign in with the public admin / admin demonstration account and select Student Management. The directory starts with 240 fictional fixture students. Search by name or ID, filter by year, home group or enrolment status, add or edit student records, view profiles, toggle synthetic portraits and import a fictional CSV. Student IDs are stable; leaving dates are required when marking a student as left. Records are kept rather than deleted.

The demo uses synthetic illustrations only. Do not upload or enter real student information. Student changes are stored in this browser and do not update the Teacher Portal's fixture rosters. Existing fixture home groups and class memberships are illustrative; only unambiguous fixture home groups are prefilled. Actual class allocation comes in V3.3.

CSV header: `student_id,first_name,last_name,preferred_name,year_level,home_group,status,enrolled_on,left_on`. Use years 7–12, active/inactive/left status and ISO dates (YYYY-MM-DD). Import up to 500 rows, 250 KB, with duplicate checking. Download the template from Student Management → Import CSV. The server version is on the [V3 development branch](https://github.com/kkieren999/RollFlow/tree/v3.0-foundation).

## V3.1 — Administration Portal preview

Select the settings cog on the public login screen and enter `admin / admin`. The admin dashboard and permanent navigation include staff management, local activity, CSV import and role descriptions. Other school-management modules are labelled as planned.

Staff directory changes (add, edit, activate/deactivate, draft class allocations and simulated password resets) persist only in this browser. Fixed demo logins remain protected and additional fictional records do not create working logins. CSV imports use the exact UTF-8 header `staff_id,username,first_name,last_name,faculty,campus` and create inactive fictional teacher records. No passwords are stored by the preview. The teacher login remains `teacher / teacher`.

For the database-backed staff interface, see the [V3 development branch](https://github.com/kkieren999/RollFlow/tree/v3.0-foundation). Never enter real staff or student information into this demonstration.

## V3 — Demo sign-in preview

The public GitHub Pages demonstration now opens with a sign-in page. Use **teacher / teacher** for the Teacher Portal, or select the settings cog and use **admin / admin** for the separate administrator overview. Sign out to switch accounts. A tab-local session flag is stored in sessionStorage; existing fictional records remain in localStorage.

These fixed, publicly visible credentials are UI demonstrations only, not real authentication or authorisation. The administrator overview is a starting page, not a functioning staff-management system. Never enter actual school passwords or personal information. Production requires a school-approved backend, secure sessions, server-enforced permissions and central storage outside GitHub.

## V2.1 — Teacher Experience & Reliability

RollFlow is a single-page, browser-based teacher attendance demonstration designed around a Queensland teaching day. All information is fictional.

### Everyday teacher workflow

- Select the **RollFlow logo** to return to today's schedule. Home is no longer a separate sidebar item.
- **My Timetable** provides day and week views, using the same date-aware schedule as the daily overview. The supplied assigned-class example data defines Wednesday lessons only; other weekdays have no invented lessons. Temporary cover plans and today's pinned supervisions appear on their applicable dates.
- Unsubmitted scheduled rolls receive a red outline 10 minutes after their lesson begins, using Australia/Brisbane time. Submission removes the overdue outline.
- **Take Attendance** uses a minimal student photo grid (30 photo controls for the example Mathematics class). Tap a photo to cycle `? → P (Present) → A (Absent) → L (Late) → ?`. Letter and outline indicate the status. Activity is not a new marking option; legacy records are retained.
- The attendance class dropdown contains assigned classes and supervision classes pinned today. Other fictional classes can be reached through Class Finder.
- Undo, Save, mandatory confirmation and submission are retained. A receipt summarises the submitted roll. Browser-storage errors produce a warning and a retry action rather than reporting successful submission.
- Submitted scheduled rolls can be corrected by opening a student's details, choosing a new attendance status and supplying a reason. The roll stays submitted and the correction is logged locally. Attendance History under School Tools also supports reviewing submitted rolls, CSV export, and reason-required reopening of a roll.

### Students and movements

- **My Classes** lists assigned teaching groups; **Class Finder** searches the directory of 34 fictional classes across Years 7–12. View class details, rosters, sample timetables and attendance.
- **Student Search** and the student details panel link to the student's own sample class memberships, timetable, submitted attendance history, movement history and attendance comments.
- Tap a student's name, right-click their portrait or long-press a portrait to open details without navigating away from the roll.
- Movement passes prevent a second active pass for the same student. New passes record departure and return timestamps and calculate elapsed minutes; old records without timestamps show duration not recorded. Active passes remain visible until returned.
- **My Cover Plan** records sample relief allocations, temporary timetable changes, supervision and handover notes.

### Profile and preferences

My Profile presents the teacher's details in a clean view, with an explicit Edit Profile action. My Preferences has 11 settings grouped under Appearance & accessibility, Teaching & attendance, and Reminders & notices. Submission confirmation, totals, overdue indicators, stable student positions and today's initial date are automatic. The day/week selector lives in My Timetable. Preferences are saved in this browser; resetting them does not remove attendance, notes, favourites or cover plans.

Earlier workspace data (favourites, recent history, teaching notes and links) is preserved. The simplified sidebar does not expose all of those optional tools. There is no global Search portal button. Help & Support explains the current workflow.

## Run locally

Open `index.html` in a modern browser. There are no dependencies or build commands.

## Host on GitHub Pages

1. Push `index.html`, `.nojekyll` and this README to the root of the `main` branch.
2. Open repository **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Choose branch **main** and folder **/(root)**, then Save.
5. Once published, GitHub shows the website link in the Pages section.

## Pin for Today — manual supervisions

From Class Finder → Class Details or Take Attendance, select Pin for Today on a class not already assigned to you. Pinned classes appear on the daily schedule and My Timetable. Pins are bound to the current Australia/Brisbane date, invalidated after midnight and do not change the permanent timetable. A manually entered cover plan can specify a date and period instead.

## Security and product status

**Demonstration only.** The attendance and workspace stores remain browser-local (`rollflow_teacher_2026_v1` and `rollflow_workspace_v2`). Local history is not a secure or tamper-resistant audit trail. There is no staff authentication, secure database, OneSchool integration, SMS delivery or school data transfer. There is no real school authorisation for class access or attendance corrections. Do not use RollFlow for genuine student attendance, live school records or sensitive personal information.

Before a real deployment, implement authorised staff access, server-side class and relief permissions, validated timetable data, secure storage and synchronisation, a durable audit trail, backups and privacy/security review. Do not add real student data or private keys to this public demonstration.

## Verification checklist

Test photo marking, Undo, Save, certification and correction; date navigation and overdue highlighting; pinned and planned cover; student-specific timetables; duplicate movement passes and elapsed durations; persistence and storage errors; dark mode, keyboard navigation and responsive layouts. Logic and rendering checks do not replace testing in real browsers and on school devices.

### RollFlow Smart Select

The main training workspace and the imported fictional school share `smart-select.js` and `styles/smart-select.css`. The search-first appearance uses a leading magnifying glass, a compact chevron that rotates when suggestions open, and a matching clear icon. The design-system reference (`design-system.html`) demonstrates both the searchable picker and the unchanged short native select. Entity pickers use a labelled, searchable combobox backed by their existing native `<select>`: the native value, required checks, change events and per-form permission/availability queries are unchanged. Search by name, identifier, class/subject or room code, use the arrow keys and Enter to select, Escape to cancel a search, or the clear control to remove a selection where the form supports it. Short roles, years, weekdays, periods, attendance states and referral priorities remain native selects. Extra-long subject, date, home group and destination lists opt in only from 11 choices.

Imported fictional staff can now also be found by the optional validated `Staff_Code` from ExportTimetable. The staff ID remains the account key; older snapshots without a staff code still work and show their existing ID. Reimport the fictional reports to populate staff codes. Staff MISIDs and passwords are not retained. This change does not affect the separate masked timetable import.

To opt in a field, add `data-smart-select="staff|student|class|room|lesson"` to its native single select (use one type). Optional `data-smart-label`, `data-smart-detail`, `data-smart-search` and `data-smart-display` on its already-eligible options supply primary/secondary text and search aliases. Do not populate new options based on the component. Only scope-approved options should be emitted by the application. Long conditional lists can use `data-smart-min="11"`.

The public source manifest in `tests/public-assets.json` is shared by `tests/prepare-pages.py` and the browser test server. The Smart Select browser suite serves the real bundle at `/RollFlow/`, checks asset types, exercises actual selections and captures responsive review screenshots. Build and run it locally with a supported Chromium executable:

```sh
GITHUB_SHA=$(git rev-parse HEAD) python3 tests/prepare-pages.py
RF_PUBLIC_ROOT=_site RF_EXPECT_SHA=$(git rev-parse HEAD) RF_SMART_SCREENSHOTS=smart-select-screenshots node tests/smart-select-browser.cjs
```

## Final platform review

The six-phase fictional workspace modernisation is tracked in [PLATFORM_MODERNISATION.md](PLATFORM_MODERNISATION.md). The final review scope, evidence and operating limits are in [PHASE6_RELEASE_REVIEW.md](PHASE6_RELEASE_REVIEW.md). Pull requests and public Pages publication use the same full verification matrix; deployment also checks the exact stamped bundle under the project URL subpath.
