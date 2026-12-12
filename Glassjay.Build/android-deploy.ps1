# Glassjay Android: build the debug APK and install + start it on the running emulator/phone.
# Usage: powershell -NoProfile -ExecutionPolicy Bypass -File Glassjay.Build\android-deploy.ps1 [-NoInstall]
param([switch]$NoInstall)
$T = Join-Path $PSScriptRoot '..\..\grayjay-tools' | Resolve-Path
$env:JAVA_HOME = "$T\jdk17"; $env:ANDROID_HOME = "$T\android-sdk"; $env:GRADLE_USER_HOME = "$T\gradle-home"
$env:Path = "$T\jdk17\bin;$T\mingit\cmd;$T\mingit\mingw64\bin;$env:Path"
Push-Location (Join-Path $PSScriptRoot '..\android')
try {
  & .\gradlew.bat assembleStableDebug --console=plain *>&1 | ForEach-Object { "$_" } |
    Select-String -Pattern 'BUILD |^e: |What went wrong' -Context 0,2
  if ($LASTEXITCODE -ne 0) { exit 1 }
  if ($NoInstall) { exit 0 }
  $adb = "$T\android-sdk\platform-tools\adb.exe"
  & $adb install -r app\build\outputs\apk\stable\debug\app-stable-x86_64-debug.apk
  & $adb shell am force-stop com.futo.platformplayer
  & $adb shell monkey -p com.futo.platformplayer -c android.intent.category.LAUNCHER 1 | Out-Null
} finally { Pop-Location }
