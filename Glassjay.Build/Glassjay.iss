; Installer for Glassjay, an unofficial modified version of Grayjay Desktop (by FUTO) with a glass look.
; Unlike FUTO's installer this packs the built app itself (it does not run
; FUTO.Updater.Client "install", which would download official Grayjay).
; Own AppId, install folder and registry key, so it sits next to an official
; Grayjay install without touching it. App data lives in the install folder
; ("Portable" marker) and is kept on uninstall.
; glass-updater\ inside the app rebuilds new official releases with the glass changes on top
; (Update button in the app); its build cache in %USERPROFILE%\.gjg is removed on uninstall.
; Built by build-installer.ps1 (which fills stage\ first).

#ifndef AppVer
  #define AppVer "1.25.0"
#endif

[Setup]
AppId=Glassjay
AppName=Glassjay
AppVersion={#AppVer}
AppVerName=Glassjay {#AppVer}
AppPublisher=Glassjay (unofficial; based on Grayjay by FUTO)
VersionInfoDescription=Glassjay Installer
VersionInfoVersion={#AppVer}
AppCopyright=Grayjay (c) FUTO Holdings, Inc. Modified as Glassjay; not made or endorsed by FUTO.
ArchitecturesInstallIn64BitMode=x64compatible
ArchitecturesAllowed=x64compatible
PrivilegesRequired=lowest
AppMutex=GlassjayInstallerMutex
CloseApplications=yes
DefaultDirName={localappdata}\Programs\Glassjay
DisableProgramGroupPage=yes
DisableDirPage=auto
LicenseFile=..\Grayjay.Desktop.Installer\Metadata\LICENSE.rtf
SetupIconFile=..\branding\glassjay.ico
WizardSmallImageFile=..\branding\png\glassjay-128.png
Compression=lzma2/max
SolidCompression=yes
OutputBaseFilename=Glassjay-{#AppVer}-Setup-x64
OutputDir=Output
UninstallDisplayIcon={app}\Glassjay.exe
UninstallDisplayName=Glassjay

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: desktopicon; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "stage\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\Grayjay.Desktop.Installer\Files\VC_redist.x64.exe"; Flags: dontcopy

[Icons]
Name: "{userprograms}\Glassjay"; Filename: "{app}\Glassjay.exe"; IconFilename: "{app}\logo.ico"; WorkingDir: "{app}"; Comment: "Grayjay with a glass look"
Name: "{userdesktop}\Glassjay"; Filename: "{app}\Glassjay.exe"; IconFilename: "{app}\logo.ico"; WorkingDir: "{app}"; Comment: "Grayjay with a glass look"; Tasks: desktopicon

[UninstallDelete]
Type: filesandordirs; Name: "{%USERPROFILE}\.gjg"

[Run]
Filename: "{app}\Glassjay.exe"; WorkingDir: "{app}"; Description: "Open Glassjay"; Flags: nowait postinstall skipifsilent

[Code]
const VC14_X64_KEY = 'SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64';

function VcRedist14X64Installed: Boolean;
var
  Installed: Cardinal;
  Version: string;
begin
  if RegQueryDWordValue(HKLM64, VC14_X64_KEY, 'Installed', Installed) then
    Result := (Installed = 1)
  else if RegQueryStringValue(HKLM64, VC14_X64_KEY, 'Version', Version) then
    Result := (Version <> '')
  else
    Result := False;
end;

function PrepareToInstall(var NeedsRestart: Boolean): string;
var
  ResultCode: Integer;
begin
  Result := '';
  if VcRedist14X64Installed then
    Exit;
  ExtractTemporaryFile('VC_redist.x64.exe');
  { The Microsoft runtime installer asks for admin itself (one UAC prompt). }
  if not ShellExec('runas', ExpandConstant('{tmp}\VC_redist.x64.exe'), '/install /quiet /norestart', '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
    Result := 'Could not start the Microsoft Visual C++ runtime installer, which Glassjay needs.'
  else if (ResultCode = 3010) then
    NeedsRestart := True
  else if (ResultCode <> 0) and (ResultCode <> 1638) then
    Result := Format('The Microsoft Visual C++ runtime failed to install (code %d).', [ResultCode]);
end;

{ One-time move from the old "Grayjay Glass" build: on a fresh Glassjay install, copy its data
  (database, settings, plugins, subscriptions, downloads, sign-ins) into the new folder.
  Only files Glassjay doesn't already have are copied, and the app's own folders are skipped.
  The old install is left as it is. }
procedure CopyOldGlassData;
var
  OldDir, NewDir: string;
  ResultCode: Integer;
begin
  OldDir := ExpandConstant('{localappdata}\Programs\Grayjay Glass');
  NewDir := ExpandConstant('{app}');
  if (CompareText(OldDir, NewDir) = 0) or not FileExists(OldDir + '\database.db') or FileExists(NewDir + '\database.db') then
    Exit;
  WizardForm.StatusLabel.Caption := 'Copying your data from Grayjay Glass...';
  Exec(ExpandConstant('{sys}\robocopy.exe'),
    '"' + OldDir + '" "' + NewDir + '" /E /XC /XN /XO /R:1 /W:1 /NFL /NDL /NJH /NJS /NP' +
    ' /XD cef wwwroot deps x64 x86 playback glass-updater' +
    ' /XF Grayjay.exe unins*.* log.txt Portable GlassUpdater.json MODIFIED.md',
    '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    CopyOldGlassData;
end;
