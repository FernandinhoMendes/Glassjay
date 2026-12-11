# Dev helper: rebuild the web UI and restart the dev build (Grayjay.Desktop.CEF\...\publish) with it.
# Usage: powershell -ExecutionPolicy Bypass -File Glassjay.Build\webdeploy.ps1
$ErrorActionPreference = 'Continue'
$P = "$env:LOCALAPPDATA\Programs"; $env:Path = "$P\nodejs;$env:Path"
$web = Join-Path $PSScriptRoot '..\Grayjay.Desktop.Web'
$pub = Join-Path $PSScriptRoot '..\Grayjay.Desktop.CEF\bin\Release\net8.0\win-x64\publish'
Push-Location $web
try {
  $out = & npm run build 2>&1
  if ($LASTEXITCODE -ne 0) { $out | Select-Object -Last 25; throw "web build failed" }
  ($out | Select-String 'built in').Line
} finally { Pop-Location }
# Stop only the instance started from this build folder.
Get-Process Glassjay, Grayjay, justcefnative -ErrorAction SilentlyContinue | Where-Object { $_.Path -like "$pub*" -or $_.Path -like "*grayjay.desktop.cef\bin\release*" } | Stop-Process -Force
Start-Sleep -Milliseconds 800
if (Test-Path "$pub\wwwroot\web") { Remove-Item "$pub\wwwroot\web" -Recurse -Force }
Copy-Item "$web\dist" "$pub\wwwroot\web" -Recurse
$p = Start-Process "$pub\Glassjay.exe" -WorkingDirectory $pub -PassThru
"started Glassjay pid $($p.Id)"
