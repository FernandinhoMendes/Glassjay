# Builds glassminsize.dll (x64) next to this script with the Visual Studio Build Tools.
$ErrorActionPreference = 'Stop'
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
$vs = & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $vs) { throw 'Visual Studio C++ build tools not found' }
$here = $PSScriptRoot
$cmd = "`"$vs\VC\Auxiliary\Build\vcvars64.bat`" >nul && cd /d `"$here`" && cl /nologo /O2 /LD /W3 glassminsize.c /link /NOLOGO user32.lib /OUT:glassminsize.dll && del glassminsize.obj glassminsize.exp glassminsize.lib"
cmd /c $cmd
if ($LASTEXITCODE -ne 0) { throw 'build failed' }
