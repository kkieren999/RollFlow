# RollFlow — Complete Platform Modernisation
## Unified Navigation, Workspaces and Role-Based Permissions

### 1. Project instructions

Modernise the entire RollFlow platform across all menu tabs, account types and school workspaces.

**GitHub repository:** https://github.com/kkieren999/RollFlow

**Existing design references:**
- Admin Command Centre
- Staff Management redesign, PR #92
- Student Management redesign, PR #93

Use these existing implementations as the foundation for the new platform. Do not unnecessarily rebuild functionality that is already working.

The objective is to transform RollFlow into a cohesive, professional, modern school management platform suitable for teaching staff, support staff, school leadership and administration.

This is an implementation task, not just a design proposal. Inspect the repository, implement the changes, test them, create pull requests and deploy verified releases.

---

# 2. Platform-wide design requirements

Every workspace must follow the same visual and interaction standards.

## Visual design

- Clean, professional school administration interface.
- Retain the existing RollFlow branding and green accent colour.
- Consistent page headings, typography, spacing, cards, tables and controls.
- Consistent light and dark modes.
- Responsive desktop, laptop, tablet and mobile layouts.
- Compact, collapsible desktop sidebar and mobile navigation.
- Clear selected menu and active tab indicators.
- Accessible keyboard navigation and visible focus indicators.
- Useful icons accompanied by descriptive labels.
- Avoid unnecessarily large banners, excessive whitespace and decorative elements.
- Use compact information-dense layouts where appropriate.

## Standard workspace layout

Each major workspace should generally contain:

1. Page heading and description.
2. Relevant primary action buttons.
3. Summary statistics where meaningful.
4. Search, filters or date controls.
5. Internal navigation tabs.
6. Main content area.
7. Contextual detail panels or profiles.
8. Appropriate empty, loading, error and restricted-access states.

Do not force irrelevant elements onto pages that do not need them.

## Search and information presentation

Use the search-first design established in Staff Management and Student Management.

- Do not automatically display entire staff or student directories.
- Allow deliberate browsing through summary counts or browse buttons.
- Provide searchable and appropriately filtered results.
- Offer list and table views where useful.
- Preserve search terms and filters when returning from profiles.
- Support keyboard navigation and touch interactions.
- Use pagination or progressive loading for large datasets.

## Navigation behaviour

- Each major menu must have a consistent purpose.
- Use internal tabs instead of creating unnecessary sidebar destinations.
- Support deep links between related workspaces.
- Preserve useful filters and selected dates when navigating.
- Use consistent back-navigation behaviour.
- Hide destinations that the account is not authorised to access.
- Do not display non-functional placeholder menus as completed features.

---

# 3. Unified master navigation

Establish the following canonical menu architecture.

| Group | Menu |
|---|---|
| Workspace | Dashboard |
| Workspace | Daily Schedule |
| Workspace | Master Timetable |
| School Management | Staff Management |
| School Management | Student Management |
| School Management | Class Management |
| School Management | Timetable Management |
| Student Services | Attendance |
| Student Services | Student Movements |
| Student Services | Classroom Management |
| Student Services | Student Support |
| Operations | Relief & Workforce |
| Operations | Alerts & Notices |
| Operations | Reports & Analytics |
| System | Account Management |
| System | Roles & Permissions |
| System | Leadership Assignments |
| System | Audit & Activity |
| System | OneSchool Import Centre |
| System | Settings |

Place My Profile, My Preferences, Help & Support and Sign out inside the personal account menu.

The master navigation defines all possible destinations. It must not expose every menu to every account.

Teacher accounts may continue to open Daily Schedule as their default landing page.

---

# 4. Individual menu development specifications

## 4.1 Dashboard

**Purpose:** Provide a role-specific command centre showing the information and actions most relevant to the current user.

### Proposed layout

- Current date and school information.
- Relevant summary statistics.
- Today's priorities.
- Outstanding actions.
- Upcoming lessons, events or duties.
- Relevant alerts.
- Quick access to commonly used workspaces.
- Search across authorised records.

### Account differences

- Administrator: school-wide operational command centre.
- Principal and Deputy: attendance, workforce, support and school priorities.
- HOD: department attendance, staffing and outstanding actions.
- YLC: year-level attendance, student wellbeing and support priorities.
- Teacher: today's lessons, outstanding rolls, duties and follow-ups.
- Support staff: assigned tasks, observations and referrals.
- Business Manager: staffing, absences and relief requirements.
- Guidance Officer: authorised caseload and outstanding referrals.

Retain the existing Admin Command Centre and extend its reusable components to other roles.

Every dashboard statistic must link to the appropriate filtered workspace where supported.

---

## 4.2 Daily Schedule

**Purpose:** Provide a personal view of the user's school day and teaching responsibilities.

### Internal views

- Today / selected day
- Weekly Schedule
- My Duties
- Outstanding Attendance, where authorised

### Features

- Chronological lesson cards.
- Current and upcoming lesson indicators.
- Class name, code, room and lesson time.
- Student count where authorised.
- Attendance submission status.
- Relief and supervision allocations.
- Room changes.
- School events and scheduling exceptions.
- Previous day, next day and Today controls.
- Date picker.
- Expandable lesson details.

### Actions

- Take attendance.
- Continue an unfinished roll.
- View class details.
- Open classroom management.
- Review assigned duties.

### Permissions

Teaching authority must determine whether attendance can be submitted.

Teacher aides may prepare drafts if permitted, but must not gain teaching authority merely through access to the schedule.

Administrators and leadership staff with teaching responsibilities must be able to access their personal teaching schedule independently of their administrative role.

---

## 4.3 Master Timetable

**Purpose:** Provide a consistent visual representation of the school timetable.

### Internal views

- School Timetable
- Year Level
- Staff
- Classes
- Rooms

### Features

- Day and week navigation.
- Year, faculty, class, staff and room filters.
- Compact and comfortable display modes.
- Current period highlighting.
- Search and highlight matching allocations.
- Expandable lesson information.
- Room and staffing conflict indicators.
- Relief and room-change indicators.
- Direct links to authorised class and staff profiles.

### Permissions

The timetable must be a shared viewing interface.

Administrators with timetable editing authority may access additional management actions. Other users should see only their authorised information.

Keep timetable editing within Timetable Management rather than overloading the viewing workspace.

Preserve existing timetable functionality and imported timetable accuracy.

---

## 4.4 Staff Management

**Purpose:** Provide one consistent staff finder and staff profile workspace across authorised account types.

Build on the existing Staff Management redesign.

### Search and filters

- Staff name.
- Preferred name where available.
- Staff ID.
- Faculty.
- Role.
- Employment or account status.
- Teaching responsibility.

### Profile tabs

1. Overview
2. Timetable
3. Classes
4. Responsibilities
5. Workforce
6. Account

### Enhancements

- Extend the same search-first interface to non-administrative staff directory users.
- Provide relevant attendance, timetable and workforce links.
- Show leadership responsibilities.
- Make staff availability visible only to authorised accounts.
- Keep account information and activation controls protected.

### Permissions

- Administrator: maintain records and access authorised account actions.
- Principal / Deputy: school-wide authorised staff review.
- HOD: assigned faculty staff.
- Business Manager / Administration Officer: operational staff information.
- Other users: only existing authorised directory information.

Do not expose confidential employment details, security information or account controls to ordinary directory users.

Staff Management should replace the separate Staff Directory interface without expanding existing access.

---

## 4.5 Student Management

**Purpose:** Provide a single, comprehensive student finder and profile interface.

Build on the existing Student Management redesign in PR #93.

### Search and filters

- Student name.
- Preferred name.
- Student ID.
- Year level.
- Home group.
- Class.
- Enrolment status.

### Profile tabs

1. Overview
2. Attendance
3. Timetable
4. Classes & Enrolments
5. Movements
6. Support & Actions
7. Activity History

### Enhancements

- Extend the shared Student Finder to teacher, leadership and support accounts.
- Display only authorised student records.
- Add contextual links to attendance, classes, movements and support.
- Preserve search and filters when returning from profiles.
- Use deliberately selected students rather than automatically exposing full directories.

### Permissions

- Administrator: authorised student administration and record editing.
- Principal / Deputy: school-wide authorised review.
- HOD: faculty-related student information.
- YLC: assigned year level.
- Teacher: existing authorised student directory information and teaching-related actions.
- Learning Support Teacher / Aide: assigned students.
- Guidance Officer: referred students.
- Relief Teacher: authorised students within allocated classes.

Restrict individual profile tabs, fields and actions where required.

Do not expose confidential support notes, account details or unrestricted history merely because a user can find a student.

Do not invent unavailable enrolment status, attendance history or imported data.

Replace the separate Student Search interface with this shared workspace.

---

## 4.6 Class Management

**Purpose:** Provide a modern class finder and class profile interface.

Merge the current Class Finder and Class Management concepts.

### Landing page

Summary cards:

- My Classes
- Accessible Classes
- Active Classes
- Classes Requiring Attention, where meaningful

### Search and filters

- Class name or code.
- Year level.
- Subject.
- Faculty.
- Teacher.
- Room.
- Day or period.
- Active status.

### Class profile tabs

1. Overview
2. Students
3. Attendance
4. Timetable
5. Classroom Management
6. Seating Plan
7. Enrolments

### Features

- Class roster with optional student portraits.
- Student count and attendance summary.
- Current teaching staff.
- Weekly class timetable.
- Class list and print view.
- Seating plan where supported.
- Recent classroom actions.
- Links to authorised student profiles.

### Permissions

Administrators can manage classes and enrolments where supported.

Teachers can access class information and perform authorised teaching actions.

Leadership staff review classes within their assigned scope.

Aides and relief teachers only receive their authorised class access and actions.

Do not grant roll-submission access merely because a class can be viewed.

---

## 4.7 Timetable Management

**Purpose:** Provide the administrative tools required to construct, maintain and publish school timetables.

### Internal tabs

1. Overview
2. Lesson Allocations
3. School Periods
4. Rooms
5. Scheduling Exceptions
6. Conflicts
7. Timetable Versions

### Features

- Create and edit supported lesson allocations.
- Manage periods and bell times.
- Manage rooms and availability.
- Review room and staff conflicts.
- Manage school events and scheduling exceptions.
- Review active and historical timetable versions.
- Validate timetable changes.
- Preview changes before publication.

### Permissions

Restrict management actions to authorised administrators or explicitly delegated staff.

Imported timetable data must not silently become editable if the existing model only supports imported snapshots.

Clearly distinguish manual planning data from published imported timetable data.

Use the OneSchool Import Centre for ingestion and Timetable Management for supported planning and operational changes.

---

## 4.8 Attendance

**Purpose:** Consolidate Attendance Overview and Attendance Review into a unified attendance workspace.

### Internal tabs

1. Overview
2. Daily Attendance
3. Class Attendance
4. Student Attendance
5. Missing Rolls
6. Drafts & Approvals
7. Trends

### Summary cards

- Attendance percentage.
- Present.
- Absent.
- Late.
- Rolls submitted.
- Rolls outstanding.
- Drafts awaiting review.

### Features

- Date, year, faculty, class and student filters.
- Daily and historical attendance.
- Attendance trends.
- Students below a configurable attendance threshold.
- Drill-down from statistics to underlying records.
- Review outstanding or incomplete rolls.
- Draft attendance workflows.
- Authorised corrections with recorded reasons.

### Permissions

- Teacher: submit and review authorised teaching rolls.
- Aide: prepare drafts where permitted.
- Leadership: review authorised records and approve where permitted.
- Administration: school-wide monitoring and authorised corrections.
- HOD / YLC: scoped attendance review.

Calculate percentages from actual eligible attendance records. Do not count missing rolls as absences.

Preserve existing attendance submission protections and historical records.

---

## 4.9 Student Movements

**Purpose:** Provide one unified interface for student passes and movements around the school.

### Internal tabs

1. Overview
2. Active Passes
3. Create Pass
4. Movement History
5. Destinations
6. Exceptions

### Features

- Active student passes.
- Time elapsed since departure.
- Student, class, destination and issuing staff.
- Expected return where supported.
- Mark student returned.
- Overdue pass indicators.
- Student movement history.
- Date and destination filters.
- Search by student.
- Links to student profiles.

### Permissions

Teachers can issue and return passes within existing authority.

Leadership can review relevant movements within scope.

Administrators can manage destinations and school-wide records.

A user may only close or modify movements where authorised.

Preserve historical destination names when destinations are renamed or removed.

---

## 4.10 Classroom Management

**Purpose:** Provide teachers and authorised staff with a central classroom management workspace.

### Internal tabs

1. Overview
2. My Classes
3. Classroom Actions
4. Behaviour Records
5. Seating Plans
6. Class Lists

### Features

- Select a class or student.
- Access frequently used classroom actions.
- Record behaviour or classroom incidents.
- Record positive acknowledgements where configured.
- Record responses.
- Create follow-up actions.
- Refer eligible concerns to Student Support.
- Review relevant previous classroom actions.
- View or manage supported seating plans.
- Display printable class lists.

### Design

Optimise for fast use during lessons.

Avoid requiring excessive navigation or typing for routine actions.

Use the same classroom action components from student profiles and class profiles.

### Permissions

The administrator configures available action types and response choices.

Teachers and other authorised staff record actions within their scope.

Leadership reviews permitted records.

Keep sensitive support cases separate from ordinary classroom activity.

Do not fabricate functionality where existing seating plan or class list support is incomplete.

---

## 4.11 Student Support

**Purpose:** Consolidate learning observations, student referrals, support tasks and follow-ups.

### Internal tabs

1. Overview
2. My Caseload
3. Observations
4. Referrals
5. Support Tasks
6. Follow-ups
7. Resolved Cases

### Summary cards

- Open referrals.
- Assigned cases.
- Outstanding follow-ups.
- Overdue tasks.
- Recently resolved cases.

### Features

- Search and filter authorised students and cases.
- Assign case owners where authorised.
- Record observations.
- Submit referrals.
- Review referrals.
- Track task status and due dates.
- Maintain case activity history.
- Link authorised cases to student profiles.
- Clearly distinguish classroom actions from confidential support records.

### Permissions

Teachers can submit referrals and manage their own authorised follow-ups.

Aides can complete assigned tasks and record permitted observations.

Learning Support Teachers manage assigned support work.

Guidance Officers manage authorised referrals and caseloads.

Leadership reviews or allocates cases within existing authority.

Administrators can configure action options and manage eligible operational queues.

Confidential notes and case details must be protected by record-level permissions. They must not leak through search results, dashboard cards or student profile summaries.

---

## 4.12 Relief & Workforce

**Purpose:** Consolidate workforce allocations, relief management, staff availability and duty allocations.

### Internal tabs

1. Overview
2. Staff Availability
3. Staff Absences
4. Relief Allocations
5. Uncovered Lessons
6. Supervision Duties
7. Allocation History

### Features

- Daily staffing overview.
- Staff absence management.
- Lessons requiring cover.
- Eligible relief staff.
- Staff workload indicators.
- Available teaching periods.
- Assign or cancel cover.
- Supervision and duty management.
- Allocation conflict detection.
- Links to staff profiles and daily schedules.

### Permissions

- Principal: eligible review and approval.
- Deputy: eligible operational management.
- Business Manager: authorised workforce management.
- Administration Officer: authorised staffing coordination.
- HOD: faculty-related review and delegated actions where granted.
- Teacher: personal allocations through Daily Schedule.

Only authorised staff may receive teaching or supervision allocations.

Preserve existing conflict detection, eligibility checks and historical records.

---

## 4.13 Alerts & Notices

**Purpose:** Provide a central notification and operational alert workspace.

### Internal tabs

1. All Alerts
2. Requires Action
3. Notices
4. Acknowledged

### Alert categories

- Attendance.
- Workforce.
- Relief.
- Timetable.
- Student movements.
- Support follow-ups.
- School notices.
- System notifications.

### Features

- Unread count.
- Severity and category indicators.
- Date and category filters.
- Acknowledge alerts.
- Deep links to relevant workspaces.
- Clear action required descriptions.
- Header notification bell.

### Permissions

Alerts must be generated and displayed only for the user's authorised scope.

Acknowledging an alert must not falsely mark the underlying issue as resolved.

Do not create fictitious live notifications or imply email/SMS delivery where no integration exists.

Reuse existing operational alert logic.

---

## 4.14 Reports & Analytics

**Purpose:** Provide actionable reporting within each user's authorised scope.

### Internal tabs

1. Overview
2. Attendance
3. Students
4. Workforce
5. Student Support
6. Department Reports
7. Year Level Reports

Only display tabs for which the user has access.

### Features

- Date range selection.
- Appropriate school, faculty and year filters.
- Summary statistics.
- Trends over time.
- Comparison charts.
- Drill-down to authorised records.
- Print-friendly reports.
- CSV export only where authorised and supported.

### Account differences

Administrators and leadership receive relevant school-level reports.

HODs receive faculty reports.

YLCs receive year-level reports.

Business Managers receive workforce and operational reporting.

Teachers receive teaching-related reporting only when authorised.

Do not expose sensitive individual information through aggregate reports or exports.

Do not display invented statistics where historical data is unavailable.

---

## 4.15 Account Management

**Purpose:** Manage staff access to RollFlow, distinct from their employment information.

### Internal tabs

1. Accounts
2. Pending Activation
3. Active Accounts
4. Restricted or Expired Accounts

### Features

- Search by name, username or staff ID.
- Filter account status and assigned role.
- Activate eligible imported fictional accounts.
- Review assigned roles.
- Configure teaching responsibilities.
- Apply module restrictions.
- Configure supported access expiry dates.
- Review available account activity.

### Permissions

Restrict account administration to authorised administrators.

Separate employment records from authentication and role configuration.

Do not claim that the existing demonstration login is production-grade authentication.

Do not expose passwords, credentials or sensitive security information.

---

## 4.16 Roles & Permissions

**Purpose:** Provide a clear and auditable interface for assigning access.

### Internal tabs

1. Role Templates
2. Permission Matrix
3. Delegated Permissions
4. Temporary Access
5. Access Preview

### Features

- Display existing role templates.
- Show authorised modules.
- Show data scope.
- Show permitted actions.
- Assign supported delegated permissions.
- Configure access start and expiry dates.
- Review and revoke temporary access.
- Preview the expected navigation and permitted actions for a selected role.

### Permission model

Every permission must distinguish:

- Module access.
- Record-level scope.
- Field-level visibility.
- Permitted action.
- Teaching authority.
- Expiry or temporary delegation.

Role templates must not silently grant more access than the existing model.

Do not merge separate imported-school delegated contexts into unrestricted school-wide authority.

A hidden button is not sufficient permission enforcement. The corresponding read, write and navigation handlers must also enforce scope.

---

## 4.17 Leadership Assignments

**Purpose:** Manage school leadership responsibilities independently of teaching responsibilities.

### Internal tabs

1. Overview
2. School Leadership
3. Departments
4. Year Levels
5. Assignment History

### Features

- Assign Principal and Deputy roles.
- Assign HOD responsibilities by faculty or subject.
- Assign YLC responsibilities by year level.
- Configure supported operational leadership responsibilities.
- Review active assignments.
- Edit or remove assignments.
- Identify assignment gaps or conflicts.

### Permissions

Only authorised administrators may create or modify assignments.

Leadership assignments determine review scope but must not automatically grant teaching authority or unrestricted administrative editing.

Preserve the existing imported-school leadership model.

Provide a clear workspace or responsibility switcher for staff with multiple responsibilities.

---

## 4.18 Audit & Activity

**Purpose:** Provide transparent review of recorded administrative and operational changes.

### Internal tabs

1. Activity History
2. Account Changes
3. Permission Changes
4. Attendance Corrections
5. Imports & Publications
6. Operational Changes

### Features

- Filter by date, user, action and record type.
- Search activity records.
- Display actor, timestamp, action and affected record.
- Link to authorised related records.
- Distinguish successful changes from rejected or unavailable operations where records exist.

### Requirements

Connect this workspace to supported imported-school and legacy activity records.

Do not combine separate school datasets.

Do not fabricate historic audit events.

Clearly identify unavailable activity sources.

The current browser-local activity history is not a tamper-proof production audit system. Label it accurately.

---

## 4.19 OneSchool Import Centre

**Purpose:** Provide a reliable, clearly structured school data import workflow.

### Internal tabs

1. Setup Wizard
2. Import Reports
3. Validation
4. Published Data
5. Import History

### Features

- Existing essential OneSchool report ingestion.
- Report identification and validation.
- Preview imported students, staff, classes and timetable data.
- Missing information warnings.
- Duplicate detection.
- Import summaries.
- Review before publication.
- Clearly identify the currently published dataset.
- Preserve supported historical versions.

### Design

Use a clear step-by-step import workflow.

Show meaningful progress and validation information.

Do not require users to re-enter information already available in validated reports.

### Safety

RollFlow currently uses fictional school data. Preserve all warnings against entering real school credentials or confidential records into the public demonstration platform.

Never silently overwrite existing records.

Do not modify the existing import parser unnecessarily.

---

## 4.20 Settings

**Purpose:** Centralise school-wide configuration and supported application settings.

### Internal tabs

1. School Profile
2. Appearance & Branding
3. Teaching Modules
4. Attendance Settings
5. Student Action Configuration
6. Movement Destinations
7. Scheduling Settings
8. Data & System Information

### Features

- School name and supported school details.
- Branding and colour settings where supported.
- Teacher module visibility.
- Supported attendance thresholds.
- Classroom action types and responses.
- Movement destination configuration.
- Scheduling preferences.
- Application version and data source information.

### Requirements

Separate school-wide settings from personal preferences.

Reuse existing configuration logic rather than creating duplicate settings stores.

Where a setting is also accessible from its operational workspace, both entry points must use the same source of truth.

Complete imported-school settings integration where supported. Otherwise hide or clearly mark unavailable functionality.

---

# 5. Personal account menu

## My Profile

Provide consistent personal information, assigned roles, leadership responsibilities, teaching authority and available profile editing.

## My Preferences

Provide supported personal preferences, including:

- Light and dark mode.
- Portrait visibility.
- List or grid preferences.
- Compact or comfortable display.
- Default landing page, if implemented.
- Accessibility and display options.

Personal preferences must not modify school-wide settings.

## Help & Support

Provide role-specific guidance explaining available workspaces and common tasks.

Include information about fictional data, account permissions and known application limitations.

Do not imply external support or ticketing services exist unless implemented.

## Sign out

End the session reliably and clear transient user-specific state.

Ensure that switching accounts cannot display the previous user's selected student, staff profile, confidential records or restricted workspace.

---

# 6. Account types and permission architecture

Preserve support for all existing account types.

| Role | Primary authority |
|---|---|
| System Administrator | System configuration and authorised school management |
| Principal | School-wide leadership and authorised approvals |
| Deputy Principal | School-wide operational and student oversight |
| Head of Department | Assigned faculty or subject |
| Year Level Coordinator | Assigned year level |
| Business Manager | School workforce and operational functions |
| Administration Officer | Authorised administrative functions |
| Teacher | Teaching responsibilities and authorised school information |
| Learning Support Teacher | Assigned teaching and student support |
| Teacher Aide | Assigned classroom support and permitted drafts |
| Relief Teacher | Temporary authorised teaching allocations |
| Guidance Officer | Referred students and authorised casework |

## Mandatory permission rules

- Use one shared interface for each functional workspace.
- Filter data and actions according to the authenticated user's authority.
- Preserve existing record scopes.
- Do not grant new access simply because menus are consolidated.
- Keep teaching authority independent of job title.
- Preserve temporary access restrictions and expiry.
- Support multiple roles without unintended permission escalation.
- Preserve separate delegated contexts where required.
- Enforce permissions on direct navigation, search, profile tabs, exports and mutation handlers.
- Prevent sensitive details from appearing in unauthorised summaries.
- Recalculate or invalidate access when roles or permissions change.

Before implementing navigation changes, create an explicit permission inventory from the current repository.

Where an existing permission is unclear, retain the more restrictive behaviour until it can be verified.

---

# 7. Unified architecture

The current RollFlow application contains separate legacy training and imported-school workspace implementations.

Modernise both using shared presentation components and compatible data adapters.

## Target structure

### Shared navigation layer

A central registry describing:

- Stable module ID.
- Menu label.
- Icon.
- Navigation group.
- Available internal tabs.
- Required permissions.
- Supported data modes.
- Route aliases.

### Shared permission layer

Resolve the active user, role, scope, teaching authority and delegated context before displaying records or enabling actions.

### Shared components

- Search bars.
- Smart Select filters.
- Summary cards.
- Profile headers.
- Tab navigation.
- Tables and list views.
- Date and week selectors.
- Status indicators.
- Empty and error states.
- Confirmation dialogues.
- Responsive page layouts.

### Data adapters

Connect shared interfaces to the existing legacy and imported data models without mixing their records.

Do not perform an uncontrolled database or storage migration.

Preserve existing local storage formats and schema compatibility wherever practical.

Any required migration must be explicitly documented, tested and reversible where possible.

### Navigation compatibility

Maintain old route aliases and existing dashboard deep links.

Examples:

- Student Search → Student Management
- Staff Directory → Staff Management
- Class Finder → Class Management
- Attendance Overview / Attendance Review → Attendance
- Learning Observations / Referrals / Follow-ups → Student Support
- Staff Availability / Relief Management → Relief & Workforce
- Department / Year Level Overview → Reports & Analytics

Retain the relevant internal tab and filter when redirecting an existing route.

---

# 8. Implementation phases

Do not attempt a complete rewrite in one enormous pull request.

## Phase 1 — Platform foundation

- Inspect current routes, permission checks and data models.
- Establish the canonical navigation registry.
- Create shared design and workspace components.
- Implement route aliases.
- Standardise personal account menus.
- Introduce reusable role-aware navigation.
- Establish tests for access and navigation.

## Phase 2 — Core people and teaching workspaces

- Staff Management across authorised accounts.
- Student Management across authorised accounts.
- Class Management.
- Daily Schedule.
- Master Timetable.

Preserve and extend the successful Staff and Student Finder designs.

## Phase 3 — Student services

- Attendance.
- Student Movements.
- Classroom Management.
- Student Support.

Unify overlapping workflows and ensure correct permission enforcement.

## Phase 4 — Operations and analytics

- Dashboard for all account types.
- Relief & Workforce.
- Alerts & Notices.
- Reports & Analytics.

Connect dashboard statistics and alerts to their relevant workspaces.

## Phase 5 — Administration and system

- Timetable Management.
- Account Management.
- Roles & Permissions.
- Leadership Assignments.
- Audit & Activity.
- OneSchool Import Centre.
- Settings.

Address existing imported-school integration gaps.

## Phase 6 — Final platform consistency

- Imported and legacy workspace consistency review.
- Account-by-account testing.
- Responsive visual review.
- Dark mode review.
- Accessibility review.
- Performance review.
- Full regression testing.
- Production publication and live smoke tests.

Each phase may be divided into smaller pull requests when necessary.

Every pull request must leave the application functional.

---

# 9. Testing and release requirements

## Required testing

For every redesigned workspace, verify:

- Correct menu visibility for all applicable roles.
- Direct route access restrictions.
- Correct record scope.
- Read and write permission enforcement.
- Search and filtering.
- Profile and tab navigation.
- Form creation and editing.
- Data persistence.
- Deep links.
- Empty and unavailable data states.
- Account switching.
- Responsive layouts.
- Light and dark mode.
- Keyboard and touch interaction.
- Browser console errors.
- Existing functionality and regression compatibility.

Use generated fictional fixtures rather than real student information.

Test desktop, tablet and mobile layouts, including approximately 1440px, 820px and 390px widths.

Capture screenshots of completed workspaces.

## Existing release checks

Retain and run the existing relevant test suites, including:

- School sandbox model and browser tests.
- Public Pages login smoke tests.
- Shared workspace browser tests.
- Smart Select browser tests.
- Admin dashboard tests.
- Staff Finder tests.
- Student Finder tests.
- Browser capacity tests.
- Static public bundle preparation.

Add new automated tests for the unified navigation, permission model and each newly implemented workspace.

Update the public asset allowlist, build scripts and publication workflow when new assets or test suites are introduced.

## Test infrastructure

Ensure browser tests:

- Close browser sessions correctly.
- Close the actual local HTTP server.
- Identify the failing test stage.
- Preserve useful diagnostic information.
- Terminate properly when tests fail.

Do not repeat the previous test shutdown issue or the HTML form ID shadowing issue.

## GitHub workflow

- Work from the latest verified main branch.
- Create feature branches.
- Use descriptive commits.
- Open pull requests with clear implementation summaries.
- Fix test failures rather than bypassing checks.
- Review screenshots before merging.
- Merge only verified changes.
- Confirm successful GitHub Pages publication.
- Confirm the live website loads and the changed workflows operate correctly.

Never report a deployment as completed until its success has been verified.

---

# 10. Definition of completion

A workspace is not complete merely because its visual design has changed.

Completion requires:

- Working functionality.
- Consistent shared design.
- Correct permissions.
- Correct data integration.
- Existing features preserved.
- Automated regression tests passing.
- Responsive visual review.
- No known serious browser errors.
- Successful deployment where applicable.

For every completed phase, report:

- Workspaces completed.
- Features implemented.
- Files changed.
- Pull request links.
- Test results.
- Deployment status.
- Known limitations.
- Remaining tasks.

Maintain a progress checklist in the repository so another development session can resume accurately.

# Final instruction

Proceed with implementation beginning at Phase 1.

Use the existing Staff Management, Student Management and Admin Command Centre as design references.

The final outcome should be a modern, unified, role-aware RollFlow platform in which each menu has a consistent purpose, while authorised information and actions change appropriately for each account type.

Do not introduce unnecessary duplicate workspaces, bypass permissions or weaken release checks.

Work incrementally, preserve existing functionality and document any unsupported features honestly.
