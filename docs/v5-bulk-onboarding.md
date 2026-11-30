# Bulk staff onboarding — synthetic staging

Staff Management now exposes Bulk activate at the top right. Review verified, named, inactive non-admin staff without usable passwords, then generate temporary passwords and activate selected or all reviewed accounts (100 at a time). The result screen shows passwords once, without storing them in plaintext. The default is unique temporary passwords; one randomly generated shared demo password is only offered for explicitly fictional DEMO- staff IDs, corresponding usernames and Fictional first names, with no additional permission grants. Never use the shared mode for actual staff.

Every activated account must change its temporary password before any protected data or action is accessible. An unchanged password is rejected; other sessions are invalidated on successful change. Existing accounts are not automatically changed. Existing name reconciliation and activation of reviewed accounts that already have passwords remain available. Staff ID verification, pending teacher approval and role assignment are not bypassed.

Remaining optimisation: reconcile names from a reviewed timetable in one operation, review conflicts rather than retyping them, and expose direct links to the existing bulk workflow. No automatic identity verification based on names alone, no automatic privilege grants, no production enablement. Use synthetic data only.
