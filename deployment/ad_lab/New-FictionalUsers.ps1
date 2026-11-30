# Run only on the isolated RF-DC virtual machine after installing the test forest.
#Requires -RunAsAdministrator
$ErrorActionPreference = 'Stop'
Import-Module ActiveDirectory
if ($env:COMPUTERNAME -ne 'RF-DC' -or (Get-ADDomain).DNSRoot -ne 'rollflow.test' -or (Get-ADDomain).NetBIOSName -ne 'ROLLFLOW') {
    throw 'This is not the designated fictional domain controller.'
}
foreach ($name in @('fictional.teacher','fictional.leader','fictional.unmapped')) {
    if (Get-ADUser -Filter "SamAccountName -eq '$name'") { throw "Account already exists: $name" }
}
foreach ($name in @('fictional.teacher','fictional.leader','fictional.unmapped')) {
    $password = Read-Host "Choose a UNIQUE fictional password for $name" -AsSecureString
    New-ADUser -Name $name -SamAccountName $name -UserPrincipalName "$name@rollflow.test" -AccountPassword $password -Enabled $true
}
Write-Output 'Created three standard fictional accounts. No administrative privileges assigned.'
