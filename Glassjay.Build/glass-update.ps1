<#
  Glassjay updater (ships inside every install, in <app>\glass-updater\).

  Rebuilds a new official Grayjay release with the glass changes on top and installs it.

    glass.patch     the glass changes, as git commits (made when the installer was built)
    glass-base.txt  the official release the installed build is based on (e.g. 25)
    mingit\         portable git (+ git-lfs)

  Steps: find the newest official release (numbered git tags on FUTO's repo), download that
  source into %USERPROFILE%\.gjg\src, apply glass.patch (if it clashes: stop, nothing is
  installed, the current app is reopened), build it the way FUTO builds releases, copy the new
  app files over the install folder (data is never touched) and start Glassjay again.
  The first run also downloads Node.js and the .NET 8 SDK into %USERPROFILE%\.gjg.

  glass-update.ps1 -InstallDir <app folder> [-WaitPid <pid>] [-Version <n>] [-Force]
  glass-update.ps1 -DryRun [-Version <n>]      # only checks whether the glass changes apply
#>
param(
  [string]$InstallDir,
  [int]$WaitPid = 0,
  [int]$Version = 0,
  [switch]$DryRun,
  [switch]$Force,
  [switch]$Unattended
)

# 'Continue': git and npm print normal messages on stderr; every step checks its own result.
$ErrorActionPreference = 'Continue'
$ProgressPreference = 'SilentlyContinue'

$RepoUrl  = 'https://github.com/futo-org/Grayjay.Desktop.git'
$NodeVer  = 'v26.15.0'
$Here     = $PSScriptRoot
$Patch    = Join-Path $Here 'glass.patch'
$BaseFile = Join-Path $Here 'glass-base.txt'
$GitExe   = Join-Path $Here 'mingit\cmd\git.exe'
# Not under AppData: packaged apps can redirect AppData\Local, which gives the build tools
# two paths for one folder (Vite then fails).
$Work     = Join-Path $env:USERPROFILE '.gjg'
$Src      = Join-Path $Work 'src'
$Stage    = Join-Path $Work 'stage'
$DotnetDir= Join-Path $Work 'dotnet'
$NodeDir  = Join-Path $Work 'node'
$LogDir   = Join-Path $Work 'logs'

New-Item -ItemType Directory -Force $Work, $LogDir | Out-Null
$Log = Join-Path $LogDir ("update-{0:yyyy-MM-dd_HH-mm-ss}.log" -f (Get-Date))
Start-Transcript -Path $Log | Out-Null
try { $Host.UI.RawUI.WindowTitle = 'Glassjay updater' } catch {}

$env:Path = "$(Join-Path $Here 'mingit\cmd');$NodeDir;$DotnetDir;$env:Path"
$env:DOTNET_ROOT = $DotnetDir
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:DOTNET_NOLOGO = '1'
$env:GIT_TERMINAL_PROMPT = '0'

function Step($t) { Write-Host ""; Write-Host "==> $t" -ForegroundColor Cyan }
function Info($t) { Write-Host "    $t" }
function Good($t) { Write-Host "    $t" -ForegroundColor Green }
function Warn($t) { Write-Host "    $t" -ForegroundColor Yellow }
$GitCfg = @('-c','safe.directory=*','-c','core.longpaths=true','-c','core.autocrlf=false','-c','core.safecrlf=false','-c','advice.detachedHead=false','-c','user.name=Glass build','-c','user.email=glass@localhost')
function Gq { & $GitExe @GitCfg -C $Src @args 2>&1; return $LASTEXITCODE }
function G  { & $GitExe @GitCfg -C $Src @args; if ($LASTEXITCODE -ne 0) { throw "git $($args -join ' ') failed ($LASTEXITCODE)" } }

function Start-App {
  if ($DryRun -or -not $InstallDir) { return }
  $exe = Join-Path $InstallDir 'Glassjay.exe'
  if (Test-Path $exe) { Info "Starting Glassjay..."; Start-Process -FilePath $exe -WorkingDirectory $InstallDir }
}
function Finish([int]$code) {
  Stop-Transcript | Out-Null
  if (-not $Unattended) { Write-Host ""; Write-Host "Log: $Log"; Write-Host "This window closes in 30 seconds."; Start-Sleep 30 }
  exit $code
}
function Fail($msg, [string[]]$details) {
  Write-Host ""; Write-Host "UPDATE STOPPED: $msg" -ForegroundColor Red
  foreach ($d in $details) { Write-Host "    $d" -ForegroundColor Red }
  if (-not $DryRun) { Write-Host "Nothing was installed. Your current Glassjay is unchanged." -ForegroundColor Yellow }
  Start-App
  Finish 1
}

function Get-File($url, $out) {
  Info "Downloading $url"
  for ($i = 1; $i -le 3; $i++) {
    try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out -TimeoutSec 600; return } catch { Warn "Attempt $i failed: $($_.Exception.Message)"; Start-Sleep 3 }
  }
  throw "Couldn't download $url"
}

function Ensure-Tools {
  if (-not (Test-Path (Join-Path $NodeDir 'node.exe'))) {
    Step "Getting Node.js $NodeVer (first update only)"
    $zip = Join-Path $Work 'node.zip'
    Get-File "https://nodejs.org/dist/$NodeVer/node-$NodeVer-win-x64.zip" $zip
    $tmp = Join-Path $Work 'node-tmp'; if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
    Expand-Archive $zip $tmp -Force
    if (Test-Path $NodeDir) { Remove-Item -Recurse -Force $NodeDir }
    Move-Item (Get-ChildItem $tmp -Directory | Select-Object -First 1).FullName $NodeDir
    Remove-Item -Recurse -Force $tmp, $zip
    Good "Node.js ready."
  }
  $haveSdk = (Test-Path (Join-Path $DotnetDir 'dotnet.exe')) -and ((& (Join-Path $DotnetDir 'dotnet.exe') --list-sdks 2>$null) -match '^8\.')
  if (-not $haveSdk) {
    Step "Getting the .NET 8 SDK (first update only)"
    $inst = Join-Path $Work 'dotnet-install.ps1'
    Get-File 'https://dot.net/v1/dotnet-install.ps1' $inst
    & powershell -NoProfile -ExecutionPolicy Bypass -File $inst -Channel 8.0 -InstallDir $DotnetDir -NoPath
    if ($LASTEXITCODE -ne 0) { throw ".NET SDK install failed" }
    Good ".NET SDK ready."
  }
}

# Put the official source for release $tag in $Src (reusing an earlier download when there is one).
function Get-Source([int]$tag) {
  if (-not (Test-Path (Join-Path $Src '.git'))) {
    New-Item -ItemType Directory -Force $Src | Out-Null
    G init --quiet
    G remote add origin $RepoUrl
    G lfs install --local
  }
  Gq am --abort | Out-Null
  G fetch --quiet --force --no-recurse-submodules origin "+refs/tags/$($tag):refs/tags/$tag"
  G checkout --quiet --force --detach "refs/tags/$tag"
  # Throw away any leftovers from an earlier build, but keep the (slow to rebuild) npm packages.
  G clean -ffdq -e node_modules -e /Grayjay.Desktop.Web/node_modules
  G submodule sync
  G submodule init
  # SyncServer is listed relative to GitHub but lives on FUTO's GitLab.
  G config submodule.SyncServer.url https://gitlab.futo.org/videostreaming/syncserver.git
  G submodule update --init --force
  G lfs pull
}

try {
  if (-not $DryRun -and -not $InstallDir) { throw "No -InstallDir given." }
  if ($InstallDir) { $InstallDir = $InstallDir.TrimEnd('\') }
  if (-not (Test-Path $Patch)) { throw "glass.patch is missing next to the updater." }

  if ($WaitPid -gt 0) {
    Step "Waiting for Glassjay to close"
    $p = Get-Process -Id $WaitPid -ErrorAction SilentlyContinue
    if ($p -and -not $p.WaitForExit(60000)) { Fail "Glassjay didn't close within a minute." }
    Good "Closed."
  }

  Step "Checking official releases"
  $refs = & $GitExe @GitCfg ls-remote --tags --refs $RepoUrl 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $refs) { Fail "Couldn't reach FUTO's source repository. Check your internet connection." }
  $tags = $refs | ForEach-Object { ($_ -split 'refs/tags/')[1] } | Where-Object { $_ -match '^\d+$' } | ForEach-Object { [int]$_ }
  $latest = ($tags | Measure-Object -Maximum).Maximum
  $base = if (Test-Path $BaseFile) { [int](Get-Content $BaseFile -Raw).Trim() } else { 0 }
  $target = if ($Version -gt 0) { $Version } else { $latest }
  Info "Installed glass build: v$base. Newest official release: v$latest. Target: v$target."
  if (-not ($tags -contains $target)) { Fail "There is no official release v$target." }
  if ($target -le $base -and -not $DryRun -and -not $Force) { Good "Already up to date."; Start-App; Finish 0 }

  Step "Downloading the official source for v$target"
  try { Get-Source $target } catch { Fail "Downloading the source failed: $($_.Exception.Message)" }
  Good "Done."

  Step "Applying the glass changes"
  $out = Gq am --3way --keep-cr --committer-date-is-author-date $Patch
  if ($LASTEXITCODE -ne 0) {
    $clash = & $GitExe @GitCfg -C $Src diff --name-only --diff-filter=U 2>$null
    if (-not $clash) { $clash = $out | Where-Object { "$_" -match 'patch failed|error:' } | Select-Object -First 8 | ForEach-Object { "$_" } }
    Gq am --abort | Out-Null
    Fail "v$target changes the same code as the glass build." (@("Clashing files:") + $clash + @("These need merging by hand; the installed app keeps working meanwhile."))
  }
  Good "Applied cleanly."
  if ($DryRun) { Good "Dry run: the glass changes apply cleanly on v$target."; Finish 0 }

  try {
    Ensure-Tools

    Step "Building the web interface"
    Push-Location (Join-Path $Src 'Grayjay.Desktop.Web')
    try {
      npm install --no-audit --no-fund; if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
      npm run build; if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }
    } finally { Pop-Location }

    Step "Building the app (this takes a few minutes)"
    if (Test-Path $Stage) { Remove-Item -Recurse -Force $Stage -ErrorAction Stop }
    Push-Location (Join-Path $Src 'Grayjay.Desktop.CEF')
    try {
      dotnet publish -r win-x64 -c Release -p:PublishSingleFile=true "-p:AssemblyVersion=1.$target.0.0" --self-contained -o $Stage
      if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed" }
    } finally {
      # Stop the build helpers dotnet leaves running, so nothing keeps the build folder in use.
      dotnet build-server shutdown | Out-Null
      Pop-Location
    }
    New-Item -ItemType Directory -Force (Join-Path $Stage 'wwwroot') | Out-Null
    Copy-Item -Recurse (Join-Path $Src 'Grayjay.Desktop.Web\dist') (Join-Path $Stage 'wwwroot\web') -ErrorAction Stop
    $rcedit = Join-Path $Src 'rcedit-x64.exe'; $cefExe = Join-Path $Stage 'cef\justcefnative.exe'
    if ((Test-Path $rcedit) -and (Test-Path $cefExe)) {
      & $rcedit $cefExe --set-icon (Join-Path $Src 'Grayjay.Desktop.CEF\logo.ico')
      & $rcedit $cefExe --set-version-string ProductName Glassjay
      & $rcedit $cefExe --set-version-string FileDescription Glassjay
    }
    if (-not (Test-Path (Join-Path $Stage 'Glassjay.exe'))) { throw "The build produced no Glassjay.exe" }
    Good "Built v$target."
  } catch {
    Fail "Building v$target failed: $($_.Exception.Message)"
  }

  Step "Installing into $InstallDir"
  $running = Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($InstallDir + '\', [StringComparison]::OrdinalIgnoreCase) }
  if ($running) { Fail "Glassjay is still running from $InstallDir. Close it and try again." }
  # App files only: data (database, settings, plugins, downloads), the Portable marker and this
  # updater are not part of the build, so they stay as they are.
  robocopy $Stage $InstallDir /E /IS /IT /R:3 /W:2 /NFL /NDL /NJH /NJS /NP /XD (Join-Path $Stage 'wwwroot') | Out-Null
  if ($LASTEXITCODE -ge 8) { Fail "Copying the new files failed (robocopy $LASTEXITCODE)." }
  robocopy (Join-Path $Stage 'wwwroot\web') (Join-Path $InstallDir 'wwwroot\web') /MIR /R:3 /W:2 /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { Fail "Copying the new interface failed (robocopy $LASTEXITCODE)." }
  # FUTO doesn't always update AppVersion.json in the source for a release (v24 says 22), and the
  # update notice compares against it, so record the version that was actually built.
  Set-Content -Path (Join-Path $InstallDir 'AppVersion.json') -Value "{`r`n  `"Version`": $target`r`n}" -Encoding ascii
  Set-Content -Path $BaseFile -Value $target -Encoding ascii
  Good "Installed."

  Write-Host ""; Write-Host "Glassjay (Grayjay v$target with the glass changes) is installed." -ForegroundColor Green
  Start-App
  Finish 0
}
catch {
  Fail "Unexpected error: $($_.Exception.Message)"
}
