# Intranet server target — synthetic qualification only

User-confirmed deployment design: one Windows installer on a trusted managed school device, local PostgreSQL, staff using only their browser over the private school intranet. No staff EXE is required; no cloud storage or external data transfers in normal operation.

The first-password flow is a synthetic-only implementation for inactive staff. Administrators verify the recipient and issue a short-lived private code; the staff member chooses their own password on the same server. This never activates the account; existing staff verification and administrator activation still apply. Pending teachers continue through Automated School Setup. No departmental credentials are requested.

The existing LocalLab setup is a staging installer, not an authorised network server. The target future release must provide a managed always-on service, internal DNS and trusted HTTPS reverse proxy, firewall limiting access to authorised school clients, loopback-only PostgreSQL/application listeners, restricted service identity, encrypted disk/backup, tested recovery and scoped staff permissions. Do not open ports or bypass TLS in staging. Local staff authentication is the proposed alternative to SSO and requires ICT approval and independent review of password enrollment/recovery, MFA policy, session and account lifecycle. This does not close or alter any release gate.

Use the single LocalLab installer artifact for isolated synthetic lab qualification. The separately built workstation package is not needed for this deployment design. Do not install over a prior runtime or use genuine records. No production installer or approval is asserted.
