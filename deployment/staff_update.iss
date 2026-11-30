; Single executable wrapper around the exact-source verified offline updater.
#ifndef PatchDir
  #error "Supply PatchDir"
#endif
[Setup]
AppId=RollFlow.StaffUpdate.S1
AppName=RollFlow Staff Update S1 (Staging)
AppVersion=5.0.0-rc.6.1
DefaultDirName={localappdata}\Programs\RollFlow-LocalLab\5.0.0-rc.6.1
DisableDirPage=no
DisableProgramGroupPage=yes
UsePreviousAppDir=no
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
Uninstallable=no
CreateUninstallRegKey=no
OutputBaseFilename=RollFlow-Staff-Update-S1-CacheRepair-x64-STAGING
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
[Files]
Source: "{#PatchDir}\*"; DestDir: "{tmp}\RollFlowStaffUpdate"; Flags: recursesubdirs createallsubdirs deleteafterinstall
[Code]
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if not FileExists(ExpandConstant('{app}\python\python.exe')) or
     not FileExists(ExpandConstant('{app}\BUILD-INFO.json')) or
     not FileExists(ExpandConstant('{app}\Start RollFlow.cmd')) then
    Result := 'Select the existing qualified RollFlow RC6.1 LocalLab application folder, not the database folder.';
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Code, I: Integer;
  Args: String;
begin
  if CurStep = ssPostInstall then begin
    Args := '-u -B "' + ExpandConstant('{tmp}\RollFlowStaffUpdate\apply_staff_update.py') + '" "' + ExpandConstant('{app}') + '"';
    for I := 1 to ParamCount do
      if CompareText(ParamStr(I), '/ROLLBACK') = 0 then Args := Args + ' --rollback';
    if not Exec(ExpandConstant('{app}\python\python.exe'), Args, ExpandConstant('{app}'), SW_SHOW, ewWaitUntilTerminated, Code) then
      RaiseException('Unable to start the verified updater. No successful update was confirmed.');
    if Code <> 0 then
      RaiseException('Update did not complete. Read the console output and preserve your database and rollback folder.');
  end;
end;
