# ICT-side verification helper. Does not install, sign, or authorise a release.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Installer,
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ExpectedSHA256,
    [Parameter(Mandatory=$true)][ValidatePattern('^[A-Fa-f0-9]{64}$')][string]$ExpectedPublisherCertificateSHA256
)
$ErrorActionPreference = 'Stop'
try {
    if (-not (Test-Path -LiteralPath $Installer -PathType Leaf)) { throw 'Missing installer' }
    if ([IO.Path]::GetExtension($Installer) -ine '.exe') { throw 'Expected EXE' }
    $actual = (Get-FileHash -LiteralPath $Installer -Algorithm SHA256).Hash
    if ($actual -ine $ExpectedSHA256) { throw 'Installer hash mismatch' }
    $signature = Get-AuthenticodeSignature -LiteralPath $Installer
    if ($signature.Status -ne 'Valid' -or -not $signature.SignerCertificate -or -not $signature.TimeStamperCertificate) {
        throw 'Valid trusted signature and timestamp certificate required'
    }
    $sha = [Security.Cryptography.SHA256]::Create()
    try {
        $publisher = ([BitConverter]::ToString($sha.ComputeHash($signature.SignerCertificate.RawData))).Replace('-', '')
    } finally { $sha.Dispose() }
    if ($publisher -ine $ExpectedPublisherCertificateSHA256) { throw 'Publisher certificate mismatch' }
    Write-Output 'Installer hash and Windows Authenticode checks passed; production approval NOT established.'
    exit 0
} catch {
    Write-Error -Message 'Installer verification failed. Do not install.' -ErrorAction Continue
    exit 1
}
