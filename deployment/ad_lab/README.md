# RollFlow fictional Windows domain laboratory

A separate, read-only browser demonstration of genuine Windows Integrated Authentication, not a live RollFlow login backend. No real EQ connections, real staff identities, passwords or student data. The IIS page verifies the actual Windows token, checks current AD enabled status and matches an explicitly mapped SID to FAKE001 or FAKE002. It never trusts browser-supplied identity headers. It shows a sample role, not an actual RollFlow dashboard. No passwords are collected by the page.

## 1. Create an isolated virtual network

Use Hyper-V on a personal Windows Pro/Enterprise/Education machine with hardware virtualisation, or another licensed hypervisor supporting a VM-only private network. Approximately 24–32 GB host RAM is preferable for three guests; actual requirements depend on the guest installations. Use legitimate Windows Server evaluation media and a licensed Windows client edition that supports domain joining. On a personal machine only, create three VMs and connect them exclusively to a **Private** virtual switch, not an external switch, NAT or your school network. No default gateway, no external DNS; stage installation media/updates before isolating. Do not join the host itself to this domain. Take clean VM snapshots before changes.

| Guest | Name | IPv4 /24 | DNS |
|---|---|---|---|
| Windows Server DC | RF-DC | 192.168.77.10 | 192.168.77.10 |
| Windows Server member | RF-WEB | 192.168.77.20 | 192.168.77.10 |
| Windows Pro client | RF-CLIENT | 192.168.77.30 | 192.168.77.10 |

## 2. Build the fictional domain

On RF-DC only, set its name and static IP using Windows settings. In Server Manager add Active Directory Domain Services and DNS. Promote to a new forest named rollflow.test with NetBIOS name ROLLFLOW; choose a unique Directory Services Restore Mode password. Reboot, then copy this folder into the VM and run New-FictionalUsers.ps1 in elevated Windows PowerShell 5.1. Enter unique made-up passwords when prompted. The three users are standard accounts, not admins. Do not use any EQ usernames or passwords.

On RF-WEB and RF-CLIENT only, configure their static addresses and DNS, then use System Properties to join rollflow.test with your fictional domain administrator. Reboot. Check DNS resolves rf-web.rollflow.test to 192.168.77.20; if necessary create an A record on RF-DC. No hosts-file hacks or real-domain connections.

## 3. Host the rehearsal page

On RF-WEB, elevated Windows PowerShell 5.1: create a dedicated lab-only TLS certificate:

    $cert = New-SelfSignedCertificate -DnsName rf-web.rollflow.test -CertStoreLocation Cert:\LocalMachine\My
    Export-Certificate -Cert $cert -FilePath C:\rf-web-lab.cer
    .\Install-LabSite.ps1 -CertificateThumbprint $cert.Thumbprint

Copy only the public .cer to RF-CLIENT over your VM transfer method; check its thumbprint matches the original. On RF-CLIENT only import the certificate into the trusted root store for this isolated lab. Never import it on the host or a school device; never export the private key. Do not bypass certificate warnings. The script installs IIS Windows Authentication and ASP.NET, restricts the lab site to HTTPS on the fixed private address and refuses a non-lab domain or machine. Windows Server installation media may be needed for feature installation on an offline guest. Do not run on an existing IIS server.

## 4. Test the browser sign-in

On RF-CLIENT sign into Windows as ROLLFLOW\fictional.teacher, open https://rf-web.rollflow.test/ in Edge and check FAKE001. If the browser asks for credentials, use only the fictional account; configure the exact lab URL as Local intranet in Internet Options on RF-CLIENT only if necessary. Automatic sign-in depends on browser and domain configuration. Record actual authentication type; do not assume Kerberos rather than NTLM. Sign out of Windows, sign in as fictional.leader and check FAKE002; fictional.unmapped must be refused. Disable fictional.teacher on RF-DC and check that new page requests are refused after AD replication; existing Windows tickets can remain valid, so the page performs a fresh directory check. Re-enable only to continue the fictional rehearsal.

Run Test-FixtureIdentity.ps1 on a Windows test machine for the nine mapping cases; this is not an IIS/domain end-to-end test. No actual VM setup is performed by GitHub CI. Check the IIS and AD flow manually in your VMs. Stop and revert the lab snapshots if there is any unexpected network connectivity.

## 5. Next integration boundary

After successful domain rehearsal, independently review a trusted IIS-to-RollFlow authentication bridge, immutable SID mapping, current account checks and session/logout handling. The demo does not create Django sessions, access the RollFlow PostgreSQL database or enable production school mode. Actual school authentication requires approved ICT configuration. Keep all school data out of this lab.

Official references:
- https://learn.microsoft.com/en-us/windows-server/identity/ad-ds/deploy/install-active-directory-domain-services--level-100-
- https://learn.microsoft.com/en-us/iis/configuration/system.webServer/security/authentication/windowsAuthentication/
