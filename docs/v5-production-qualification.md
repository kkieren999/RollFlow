# Consolidated production qualification — synthetic only

This work does not change rollflow/release_policy.py or authorise real OneSchool records. Use only generated fixtures. This public repository must not receive real identities, school exports, secrets, certificates with private keys, completed approval forms or private test evidence.

## Engineering delivered for review
- Offline fixture ID-token verification using PyJWT and pinned fixture RSA keys; verifies signature, exact issuer/audience, nonce, MFA context and fresh authentication. The experiment has no network, authorization code exchange, state/PKCE transaction, discovery/JWKS rotation, provider revocation or real IdP registration. PyJWT is a qualification-only dependency.
- Persistent binding plus short-lived fixture lease with local account and revocation recheck. Not wired to Django authentication; no login route or cookie issuance. Existing staging login remains unchanged.
- CI qualification covers these experiments and existing synthetic OneSchool formats, publication/reconciliation and operational security workflows. Test results are not school acceptance or a load test.
- Verify-SignedInstaller.ps1 checks SHA-256 and Windows Authenticode status, timestamp certificate presence and an independently supplied publisher certificate SHA-256. It does not sign or install anything; Windows trust policy and ICT validation still apply. Never take expected hashes or certificate pins from an untrusted installer source.

## Remaining institution-dependent and engineering gates
| Gate | Required evidence and work before release |
|---|---|
| Identity | ICT selects IdP and approved protocol/MFA semantics. Implement reviewed authorization-code flow, state/nonce/PKCE, key rotation, immutable mapping, revocation/disable/reactivate, server-side sessions, CSRF, logout and no local fallback. Test provider outages and concurrent revocation. |
| OneSchool | Data owner approves import/export process and formats; validate history, reconciliation, delivery confirmation, correction, rollback and authorised operation in a restricted environment. No live endpoint or writeback assumed. |
| Security | Independent threat model, dependency/SBOM and application/infrastructure review, resolve findings, penetration and concurrent workflow tests. |
| Privacy | School classification, retention/deletion, disclosure, access and data minimisation approval; no real exports on personal devices or public CI. |
| Operations | Attendance, movements, relief, support and fallback acceptance with accountable leads. |
| Deployment | Approved central HTTPS/managed clients, restricted service, certificate trust and signing via approved protected infrastructure; verify exact installer hash and signature. |
| Recovery | Encrypted private archive/key/database backups, isolated recovery and rollback, agreed RPO/RTO and incident procedures. |
| Capacity | School-scale synthetic concurrency, soak, failover and accessibility thresholds agreed and measured. |
| Interface | All-role protected UI, device and assistive-technology acceptance. |
| Pilot | Fictional rehearsal, training and signed exact-release decision by authorised governance. |

All ten launch gates remain open. Keep evidence privately and review against the exact commit and installer digests. Do not enable school mode or import genuine OneSchool records under this candidate. A future independently reviewed release and authorised deployment are required.

## Complete Windows qualification build
The qualification branch runs the existing full Windows installer pipeline, including native PostgreSQL setup, backup-first migration, isolated restore, packaged browser checks and release hash verification. The new schema and handover files must be present in both relevant installed packages. This is a new checkout of RC6.1, not a new approved version. Use a clean isolated lab installation; never overwrite build 413 or 417, reuse their updater or downgrade against migrated state. The build remains unsigned synthetic STAGING even if every job passes. No production signing or distribution is initiated.
