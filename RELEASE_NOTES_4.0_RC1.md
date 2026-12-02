# RollFlow 4.0.0-rc.1 — release candidate

**Status:** review candidate for fictional browser-local use. Not a production school system. No deployment is requested by this candidate.

## Consolidated changes

| Phase | Included functionality |
|---|---|
| P0 | Brisbane-date attendance guards, compatible reimport preservation, period-specific attendance, original roll history and connected school records |
| P1 | Academic-year validation, larger parser limits, pagination, selected-day schedules and imported bell periods |
| P2 | Published school branding, responsive light/dark imported workspaces, build identification |
| P3.1 | Staff absence and relief allocation with original lesson identity and actual attendance authorship |
| P3.2 | Six scoped primary leadership dashboards |
| P3.3 | Support referral ownership, interventions, escalation, follow-up and resolution |
| P3.4 | Derived operational alerts, thresholds and personal acknowledgements |
| P3.5 | Additional independent role assignments, temporary grants, delegated actions and audit records |

This branch contains the stacked P0–P3.5 implementation. Earlier drafts #74–84 should not be merged independently if this consolidated candidate is accepted. The P0 and P1 branches each contain the equivalent iframe readiness correction. No prior branches are closed or changed by this release.

## RC1 corrections and targeted audit

- P3.5 imported-browser CI timed out because Roles & Permissions was hidden under the compact Account Management route. Expose a dedicated route for imported administration; retain the legacy grouping.
- Escape imported school names in the main administrator header.
- Preserve the original attendance submission receipt when a teacher corrects an existing roll; correction history records the correcting actor and time. Older rolls without receipts are not given invented original timestamps.
- Inactive original staff cannot own unsubmitted lessons or access a roster; an unsubmitted lesson with inactive original staff requires cover.
- Reject malformed stored delegation dates and inconsistent administrator/staff case projection contexts.
- Reuse the selected delegated scope during rendering to avoid repeatedly rebuilding cohort relationships for each lesson.
- Add release version 4.0.0-rc.1 and a review-only artifact gate using the same public bundle preparation as the future main-only publishing workflow.
- Final acceptance found that exported fictional JSON snapshots had no restore route. The wizard now restores a validated complete snapshot with explicit replacement confirmation; invalid files and storage failures leave the existing school intact. The current snapshot can be exported before replacement.

Audit scope: selected static code review and regression assertions, not an independent penetration test. The new delegation checks restrict the selected role and scope at mutation time; they do not secure direct administrator sandbox views or the browser's local storage. Primary leadership permissions are independent of additional delegated grants. No server-side authentication or immutable audit. No real student or staff data.

## Verification and release gates

Before RC1, P0 through P3.4 passed their recorded CI workflows. P3.5 passed school-model, public-login and shared-workspace but failed imported-browser at the navigation route above. RC1 includes the fix and eight new audit assertions (366 total in a JavaScript compatibility harness). Final native Node/Playwright and packaging results must be checked on the actual RC1 pull request.

Required before release approval:

1. All six RC1 matrix jobs pass: school-model, imported-browser, browser-capacity, public-login, shared-workspace and package-preview. Review any additional required workflows on the main-target PR.
2. Inspect the review artifact, including the two version markers and stamped checkout SHA. It is a static review bundle, not a deployed site.
3. Manually review mobile, tablet and desktop views in light/dark mode, import workflow, teacher/relief/leader switching, case lifecycle, alerts, delegation and revocation.
4. Review representative import performance and storage. The review-only browser capacity job measures publication and preserves the previous snapshot when browser quota is reached; results vary by browser profile and available storage.
5. Confirm fictional-only usage, known limitations, rollback plan and explicit deployment approval. Merging a main-target PR can trigger the existing main-only Pages publisher, which reruns regression tests before deploying. Do not merge merely to inspect the candidate.

## Known limitations

- Browser-local storage; no secure authentication, real RBAC, cross-device sync or server-side audit. Local time and records can be changed by the browser operator.
- Imported and legacy Rivergum training environments remain separate. Unsupported imported modules do not silently use legacy data.
- The parser accepts up to 50,000 timetable rows; browser quota may be lower. In the [review-only browser capacity run](https://github.com/kkieren999/RollFlow/actions/runs/46786010758), 1,000, 5,000 and 20,000 rows published and survived refresh. A 50,000-row file validated but its roughly 9.9 MB serialized snapshot exceeded that browser's storage allowance; the previous school remained unchanged. The measured results are for synthetic CSV data and one CI browser profile, not a guarantee for other devices. Native SM110 primary-school compatibility is not fully verified.
- Relief availability does not cover external commitments, duties, qualifications, part-day absences or external hires.
- Additional delegated roles do not confer case ownership or additional-role alerts; primary role permissions are unchanged. HOD scope is an imported subject, not a faculty mapping.
- Alerts are active-condition projections, not background monitoring, push notifications or a durable incident-resolution log.
- Support escalation is an internal priority flag, not an emergency or safeguarding notification.
- Archived records and corrections remain in the local JSON snapshot; clearing browser data deletes local records.

## Rollback and review

Download the fictional snapshot before replacing or clearing local data. The setup wizard can restore its complete JSON snapshot into a compatible browser profile after validation, subject to browser storage quota. Review the artifact in an isolated browser profile with fictional reports. If approved and subsequently deployed, retain the pre-release main commit and use a reviewed revert/redeployment rather than deleting browser storage. Restoring application code is not a guaranteed reverse migration of browser-local records. No merge, release tag or deployment is performed by this draft.
