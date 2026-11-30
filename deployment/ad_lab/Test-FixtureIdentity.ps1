$ErrorActionPreference = 'Stop'
Add-Type -Path (Join-Path $PSScriptRoot 'site/App_Code/FixtureIdentity.cs')
$a='S-1-5-21-123-456-789-1001'
$b='S-1-5-21-123-456-789-1002'
$c='S-1-5-21-123-456-789-1003'
function Check($actual,$expected) { if ($actual -ne $expected) { throw 'Fixture policy assertion failed' } }
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.teacher',$a,$a,$b)) 'FAKE001'
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.leader',$b,$a,$b)) 'FAKE002'
Check ([FixtureIdentity]::Resolve($false,$true,'ROLLFLOW\fictional.teacher',$a,$a,$b)) $null
Check ([FixtureIdentity]::Resolve($true,$false,'ROLLFLOW\fictional.teacher',$a,$a,$b)) $null
Check ([FixtureIdentity]::Resolve($true,$true,'OTHER\fictional.teacher',$a,$a,$b)) $null
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.teacher',$c,$a,$b)) $null
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.unmapped',$c,$a,$b)) $null
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.teacher',$a,$a,$a)) $null
Check ([FixtureIdentity]::Resolve($true,$true,'ROLLFLOW\fictional.teacher','invalid','invalid',$b)) $null
Write-Output 'Nine fictional SID mapping tests passed.'
