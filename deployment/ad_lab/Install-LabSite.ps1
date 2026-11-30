# Run only in RF-WEB member SERVER VM. No host or school network changes.
#Requires -RunAsAdministrator
param(
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{40}$')][string]$CertificateThumbprint
)
$ErrorActionPreference = 'Stop'
$computer = Get-CimInstance Win32_ComputerSystem
if ($env:COMPUTERNAME -ne 'RF-WEB' -or -not $computer.PartOfDomain -or $computer.Domain -ne 'rollflow.test' -or $computer.DomainRole -ne 3) {
    throw 'Only the dedicated fictional RF-WEB member server is supported.'
}
if (-not (Get-NetIPAddress -AddressFamily IPv4 -IPAddress '192.168.77.20' -ErrorAction SilentlyContinue)) {
    throw 'Expected isolated lab address 192.168.77.20.'
}
if (Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue) {
    throw 'Disconnect routed networks; this lab must have no default IPv4 gateway.'
}
$cert = Get-Item "Cert:\LocalMachine\My\$CertificateThumbprint"
if (-not $cert.HasPrivateKey -or $cert.NotAfter -le (Get-Date) -or
    -not ($cert.DnsNameList | Where-Object { $_.Unicode -eq 'rf-web.rollflow.test' })) {
    throw 'Expected a current TLS certificate for rf-web.rollflow.test with private key.'
}
$root = 'C:\RollFlow-Fictional-AD-Lab'
if (Test-Path $root) { throw 'Lab site directory already exists; use a clean VM snapshot.' }
Install-WindowsFeature Web-Server,Web-Windows-Auth,Web-Asp-Net45,Web-Mgmt-Tools | Out-Null
Import-Module WebAdministration
if (Test-Path 'IIS:\Sites\RollFlow-Fictional-Lab') { throw 'Site already exists.' }
if (Test-Path 'IIS:\AppPools\RollFlow-Fictional-Lab') { throw 'App pool already exists.' }
if (Get-WebBinding -Protocol https | Where-Object { $_.bindingInformation -like '*:443:*' }) { throw 'Existing HTTPS binding; use a clean VM.' }
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'site') -Destination $root -Recurse
$teacher = ([System.Security.Principal.NTAccount]::new('ROLLFLOW','fictional.teacher')).Translate([System.Security.Principal.SecurityIdentifier]).Value
$leader = ([System.Security.Principal.NTAccount]::new('ROLLFLOW','fictional.leader')).Translate([System.Security.Principal.SecurityIdentifier]).Value
[xml]$config = Get-Content -LiteralPath "$root\web.config"
($config.configuration.appSettings.add | Where-Object key -eq 'TeacherSid').value = $teacher
($config.configuration.appSettings.add | Where-Object key -eq 'LeaderSid').value = $leader
$config.Save("$root\web.config")
New-WebAppPool -Name 'RollFlow-Fictional-Lab' | Out-Null
Set-ItemProperty 'IIS:\AppPools\RollFlow-Fictional-Lab' managedRuntimeVersion 'v4.0'
# New site is created stopped by stopping immediately; the VM is private and
# the app itself refuses HTTP and anonymous identities.
New-Website -Name 'RollFlow-Fictional-Lab' -IPAddress '192.168.77.20' -Port 443 -PhysicalPath $root -ApplicationPool 'RollFlow-Fictional-Lab' -Ssl | Out-Null
Stop-Website -Name 'RollFlow-Fictional-Lab'
$site = 'RollFlow-Fictional-Lab'
Set-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Location $site -Filter 'system.webServer/security/authentication/anonymousAuthentication' -Name enabled -Value $false
Set-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Location $site -Filter 'system.webServer/security/authentication/windowsAuthentication' -Name enabled -Value $true
Set-WebConfigurationProperty -PSPath 'MACHINE/WEBROOT/APPHOST' -Location $site -Filter 'system.webServer/security/access' -Name sslFlags -Value 'Ssl'
(Get-WebBinding -Name $site -Protocol https).AddSslCertificate($CertificateThumbprint,'My')
New-NetFirewallRule -DisplayName 'RollFlow fictional lab HTTPS' -Direction Inbound -Action Allow -Protocol TCP -LocalAddress '192.168.77.20' -LocalPort 443 -RemoteAddress '192.168.77.0/24' -Profile Domain | Out-Null
Start-Website -Name $site
Write-Output 'Fictional lab: https://rf-web.rollflow.test/ — no RollFlow application login or production access.'
