# Staff Update S1 — RC6.1 staging only

For the exact successful LocalLab build 413 (cac217a). This is an application-only update; no schema changes, runtime replacement, new database or new production approval. The original published CSV is needed to fill missing names. Do not use actual school records.

1. Close RollFlow and stop all servers. Download the Staff Update S1 artifact from the successful GitHub Actions run; extract the ZIP and run the single EXE after verifying its SHA-256.
2. Select the folder containing Start RollFlow.cmd from build 413. Follow the console prompts; select the existing staging database and supply a new private snapshot location on approved encrypted storage. Preserve the rollback folder.
3. Open the existing RollFlow shortcut and database. Go to Staff Management → Bulk staff setup. Upload the exact published synthetic timetable CSV and confirm. Names only fill blank existing unverified inactive generated accounts. No source CSV or MISID is saved, no role or permission changes occur.
4. Verify staff identities and reset individual passwords. Select or activate all eligible accounts in the bulk review. Roles remain separate. Reconcile or republish connected access if required.
5. If rollback is needed, run the same EXE with /ROLLBACK after stopping the server. Only application files are restored, not database changes. Earlier or modified versions are refused; preserve existing installations.

The EXE is unsigned. Staff password provisioning and bulk role assignment are not included. Production remains blocked.

## Cache repair revision
The replacement CacheRepair executable restores only exact, manifested CPython 3.14 dependency cache files backed by a verified original Python source file. It refuses altered source, binary or repair payloads, and verifies the complete manifest before and after the update. No database files are repaired or replaced by this mechanism. Use the new CacheRepair artifact, not the earlier S1 executable.
