# R8 menu and UI acceptance review

This audit separates a modern workspace from original-specification acceptance. A shared heading, tabs or passing smoke check does not establish that every original requirement is complete. `MODERNISATION_REQUIREMENTS.json` remains the authority for requirement statuses; Verify and Partial remain open.

The subsequent requirement-by-requirement supported acceptance is recorded in `FINAL_SUPPORTED_ACCEPTANCE.md` and PR #119: 703 supported/conditional Complete, 32 explicit Partial, 0 Verify. The boundary below describes this earlier audit stage; the final review supplies the current dispositions without claiming the remaining source/model gaps are fulfilled.

## Scope and evidence

Baseline: R7 production commit `18acd9d44d9f6b283248854a49b0046c3dc7e938`. All 20 canonical destinations are inventoried below. `tests/acceptance-browser.cjs` visits imported administrator destinations, every exposed shared service tab, available training administrator destinations and the teacher Daily Schedule. It captures each main view at 1440px light/dark, 820px light and 390px dark, plus retained workflow views. `coverage.json` records actual visited pages, DOM checks and errors; screenshots are uploaded as `rollflow-r8-acceptance-review`.

The existing phase6 suite separately exercises all 13 training identities, imported teaching/leadership/delegated contexts, direct navigation, keyboard focus, responsive themes and capacity. Functional suites continue to cover writes, persistence, scope, confidentiality and revocation. These checks are targeted accessibility/contrast contracts, not full accessibility certification. Screenshot review and merged-build/live checks are required before release completion.

## Every menu

| Menu | Main UI | Retained workflow or limit to review |
|---|---|---|
| Dashboard | Modern command centre / shared operational review | Role-specific metrics and source-specific priorities |
| Daily Schedule | Modern schedule and resource controls | Existing roll, relief and duty tools; imported duties/events unavailable |
| Master Timetable | Modern shared resource viewer | Source rooms and relief overlays; independent imported faculty/room-change feeds unavailable |
| Staff Management | Modern shared finder and profiles | Existing authorised record/account editors |
| Student Management | Modern shared finder and profiles | Restricted tabs and existing administration editors |
| Class Management | Modern finder and class profiles | Existing enrolment tools and roster-authorised seating |
| Timetable Management | Modern shared review/editor presentation | Original planning/publication logic retained; manual training planning differs from source-managed imported snapshots |
| Attendance | Modern shared review plus retained marking/correction forms | Role-specific drafts, approvals and eligible recorded marks |
| Student Movements | Modern shared review plus retained pass tools | Historic metadata may be unavailable; no invented expected return |
| Classroom Management | Modern shared review/seating plus retained action forms | Imported action/response dictionaries unavailable |
| Student Support | Modern review plus retained case/referral tools | Training workflows and imported case ownership are distinct |
| Relief & Workforce | Modern review plus retained allocation tools | Imported external availability/duty rosters unavailable |
| Alerts & Notices | Modern shared review | Existing notice editor; acknowledgement does not resolve conditions |
| Reports & Analytics | Modern shared reporting | Recorded history only; progressive rows, full matching CSV, displayed-record printing |
| Account Management | Modern review plus retained access/status editors | Imported general restrictions/expiry are not modelled |
| Roles & Permissions | Modern matrix/preview plus retained delegation editor | Independent contexts and existing grants preserved |
| Leadership Assignments | Modern grouped review/coverage/history plus retained editor | Imported subject grouping, one primary role per staff identity |
| Audit & Activity | Modern structured review | Recorded local history only; related-account links do not reconstruct absent history |
| OneSchool Import Centre | Modern shared review/editor presentation and wizard steps | Original source validation/publication and supported history retained, including unpublished setup |
| Settings | Modern shared review/editor presentation with grouped configuration | Personal/source-managed/unavailable settings explicitly distinguished; original stores and confirmation rules retained |

Personal account tools are covered by the imported-personal and shared-workspace suites: My Profile, My Preferences, Help & Support, Sign out, identity isolation and transient-state clearing.

The subsequent mixed-editor cleanup is documented in `EDITOR_UI_CLEANUP.md`. These presentation updates do not change the requirement-level acceptance boundary below.

## R8 corrections

- Reports progressively render 100 records at a time, including all-recorded date selections. Show More reveals the next batch. CSV retains all matching records; printing uses the displayed records and explicitly identifies that scope.
- Previous-period report comparisons now include labelled paired charts, alongside exact values and units in the comparison table. Measures use independent scales; missing rates are not graphed as zero.
- Print actions use the neutral label “Print displayed records” across service and system reviews.
- Administrator dashboards retain the original command centre search and statistics without duplicating them in the shared review chrome. Role dashboards retain their scoped summaries and search; review tabs and all existing command-centre actions remain available.
- Shared service reviews remove inherited empty heading-only cards when their heading is already supplied by the workspace. Forms, guidance, identified sections and operational controls are preserved.
- Screenshot review caught pale lesson text on white Daily Schedule cards in dark mode. The retained card surface now follows shared theme tokens, including current/cover states. The targeted contrast contract now samples lesson times, titles, metadata and status text in addition to service headings.

## Acceptance boundary and remaining work

This is a release-review gate and an evidence-backed menu inventory, not a blanket declaration that all original specifications are complete. Existing Partial source-model gaps remain open. Unreviewed individual requirements retain Verify rather than being silently accepted from a suite result. The requirement ledger is reconciled selectively for shipped R5–R7 features with named code/test evidence. A later acceptance decision must resolve the remaining Verify/Partial rows; there is no claim of a production Windows/intranet installation, backend authentication, shared database or tamper-proof audit.

The release PR records actual screenshot review, final CI, publication and live-file verification. The final report must distinguish release success from full specification acceptance.
