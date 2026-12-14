<#
  Builds the Glassjay installer.

    1. exports the glass changes (tag glass-base .. branch main) as updater\glass.patch
    2. builds the web UI and the app
    3. assembles stage\: app + Portable marker + glass-updater\ + GlassUpdater.json
    4. compiles Glassjay.iss -> Output\Glassjay-1.<v>.<patch>-Setup-x64.exe

  Needs: git, Node.js (npm), the .NET 8 SDK and Inno Setup 6+ (ISCC.exe), plus a MinGit folder
  (portable git for Windows) that is shipped inside the app for the updater. Each is taken from
  PATH or the parameters below; a "grayjay-tools" folder next to the repo is used if present.
  Uncommitted edits are not included: commit them first.

  Run it from the real folder path, not from a subst'ed drive (Vite can't build through one).
#>
param(
  [switch]$SkipBuild,
  [int]$Patch = 1,   # Glassjay's own fixes on top of one official version: 1.<official>.<patch>
  [string]$MinGit,
  [string]$Iscc,
  [string]$Branch = 'main'   # branch whose commits become the update patch (its desktop files must match the checkout)
)

$ErrorActionPreference = 'Continue'
$Build = $PSScriptRoot
$Repo  = Split-Path $Build -Parent
$Stage = Join-Path $Build 'stage'
$Upd   = Join-Path $Build 'updater'
$Tools = Join-Path (Split-Path $Repo -Parent) 'grayjay-tools'

# Optional local tool folder (portable git, .NET SDK, Node.js).
if (Test-Path $Tools) {
  $env:Path = "$(Join-Path $Tools 'mingit\cmd');$(Join-Path $Tools 'dotnet');$(Join-Path $env:LOCALAPPDATA 'Programs\nodejs');$env:Path"
  if (Test-Path (Join-Path $Tools 'dotnet')) { $env:DOTNET_ROOT = Join-Path $Tools 'dotnet' }
}
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
if (-not $MinGit) { $MinGit = Join-Path $Tools 'mingit' }
if (-not $Iscc) {
  $Iscc = @("$env:LOCALAPPDATA\Programs\Inno Setup 7\ISCC.exe", "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
            "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe", "$env:ProgramFiles\Inno Setup 6\ISCC.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
}

function Step($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Cyan }
function Die($m) { Write-Host "FAILED: $m" -ForegroundColor Red; exit 1 }
$GitExe = (Get-Command git -ErrorAction SilentlyContinue).Source
if (-not $GitExe) { Die "git not found" }
if (-not (Test-Path (Join-Path $MinGit 'cmd\git.exe'))) { Die "MinGit folder not found (pass -MinGit <folder>)" }
if (-not $Iscc) { Die "Inno Setup (ISCC.exe) not found (pass -Iscc <path>)" }
if ((subst | Select-String ([regex]::Escape($Repo.Substring(0,2)) + '\\:'))) { Die "Run this from the real folder path, not a subst drive." }

Step "Checking the source"
if ((& $GitExe -c safe.directory=* -C $Repo rev-parse --abbrev-ref HEAD).Trim() -ne 'main') { Die "Source is not on branch 'main'." }
if ($Branch -ne 'main') {
  # The app is built from the checkout, the patch from $Branch: both must have the same desktop files.
  & $GitExe -c safe.directory=* -C $Repo diff --quiet $Branch HEAD -- . ':(exclude)android' ':(exclude)MODIFIED.md' ':(exclude)Glassjay.Build' ':(exclude).gitmodules'
  if ($LASTEXITCODE -ne 0) { Die "Branch '$Branch' and the checkout differ outside android/." }
  Write-Host "    update patch from branch '$Branch'"
}
if (& $GitExe -c safe.directory=* -C $Repo status --porcelain --untracked-files=no) { Write-Host "    note: uncommitted edits are not in the update patch" -ForegroundColor Yellow }
$base = [int]((& $GitExe -c safe.directory=* -C $Repo show 'glass-base:Grayjay.ClientServer/AppVersion.json' | Out-String | ConvertFrom-Json).Version)
Write-Host "    based on official Grayjay v$base"

Step "Exporting the glass changes"
New-Item -ItemType Directory -Force $Upd | Out-Null
# Raw bytes straight from git (PowerShell pipes would re-encode the binary parts).
$psi = New-Object System.Diagnostics.ProcessStartInfo $GitExe, "-c safe.directory=* -c core.autocrlf=false -C `"$Repo`" format-patch --binary --no-signature --stdout glass-base..$Branch"
$psi.RedirectStandardOutput = $true; $psi.UseShellExecute = $false
$p = [System.Diagnostics.Process]::Start($psi); $fs = [IO.File]::Create((Join-Path $Upd 'glass.patch')); $p.StandardOutput.BaseStream.CopyTo($fs); $fs.Close(); $p.WaitForExit()
if ($p.ExitCode -ne 0) { Die "format-patch failed" }
Set-Content -Path (Join-Path $Upd 'glass-base.txt') -Value $base -Encoding ascii
Write-Host ("    glass.patch: {0:N0} KB" -f ((Get-Item (Join-Path $Upd 'glass.patch')).Length/1KB))

if (-not $SkipBuild) {
  Step "Building the web UI"
  Push-Location (Join-Path $Repo 'Grayjay.Desktop.Web')
  if (-not (Test-Path node_modules)) { npm install }
  npm run build; $ok = $LASTEXITCODE -eq 0
  Pop-Location; if (-not $ok) { Die "web build failed" }

  Step "Building the app"
  if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage }
  Push-Location (Join-Path $Repo 'Grayjay.Desktop.CEF')
  dotnet publish -r win-x64 -c Release -p:PublishSingleFile=true "-p:AssemblyVersion=1.$base.$Patch.0" --self-contained -o $Stage; $ok = $LASTEXITCODE -eq 0
  Pop-Location; if (-not $ok) { Die "dotnet publish failed" }
  Copy-Item -Recurse (Join-Path $Repo 'Grayjay.Desktop.Web\dist') (Join-Path $Stage 'wwwroot\web')
  $rcedit = Join-Path $Repo 'rcedit-x64.exe'; $cefExe = Join-Path $Stage 'cef\justcefnative.exe'
  & $rcedit $cefExe --set-icon (Join-Path $Repo 'Grayjay.Desktop.CEF\logo.ico')
  & $rcedit $cefExe --set-version-string ProductName Glassjay
  & $rcedit $cefExe --set-version-string FileDescription Glassjay
}

Step "Assembling the install folder"
Set-Content -Path (Join-Path $Stage 'Portable') -Value 'Data is kept in this folder.' -Encoding ascii
Copy-Item (Join-Path $Repo 'MODIFIED.md'), (Join-Path $Repo 'LICENSE.md') $Stage -Force
$gu = Join-Path $Stage 'glass-updater'
if (Test-Path $gu) { Remove-Item -Recurse -Force $gu }
New-Item -ItemType Directory -Force $gu | Out-Null
Copy-Item (Join-Path $Build 'glass-update.ps1'), (Join-Path $Upd 'glass.patch'), (Join-Path $Upd 'glass-base.txt') $gu
robocopy $MinGit (Join-Path $gu 'mingit') /E /NFL /NDL /NJH /NJS /NP | Out-Null
Set-Content -Path (Join-Path $Stage 'GlassUpdater.json') -Value '{ "script": "glass-updater\\glass-update.ps1" }' -Encoding ascii

Step "Compiling the installer"
& $Iscc /Qp "/DAppVer=1.$base.$Patch" (Join-Path $Build 'Glassjay.iss')
if ($LASTEXITCODE -ne 0) { Die "ISCC failed" }
Get-ChildItem (Join-Path $Build 'Output') -Filter "*1.$base.$Patch*" | ForEach-Object { Write-Host ("    {0}  {1:N0} MB" -f $_.FullName, ($_.Length/1MB)) -ForegroundColor Green }
