$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$appDir = Join-Path $root 'apps\boveda-desktop'
$statusDir = Join-Path $root '08 Automatizacion\Segundo cerebro'
$statusFile = Join-Path $statusDir 'build-status.json'
$cargo = Join-Path $env:USERPROFILE '.cargo\bin\cargo.exe'
$vswhere = 'C:\Program Files (x86)\Microsoft Visual Studio\Installer\vswhere.exe'
$deadline = (Get-Date).AddMinutes(60)

New-Item -ItemType Directory -Force $statusDir | Out-Null
try {
  $installation = ''
  while ((Get-Date) -lt $deadline -and -not $installation) {
    if (Test-Path $vswhere) {
      $installation = (& $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1).Trim()
    }
    if (-not $installation) { Start-Sleep -Seconds 15 }
  }
  if (-not $installation) { throw 'Build Tools no terminó dentro de 60 minutos.' }
  $vcvars = Join-Path $installation 'VC\Auxiliary\Build\vcvars64.bat'
  if (-not (Test-Path $vcvars)) { throw 'No se encontró vcvars64.bat.' }
  $build = cmd.exe /c "`"$vcvars`" >nul && `"$cargo`" build --release" 2>&1
  if ($LASTEXITCODE -ne 0) { throw ($build | Out-String) }
  $exe = Join-Path $appDir 'target\release\boveda-desktop.exe'
  if (-not (Test-Path $exe)) { throw 'La compilación no produjo boveda-desktop.exe.' }
  $shell = New-Object -ComObject WScript.Shell
  foreach ($destination in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Startup'))) {
    $shortcut = $shell.CreateShortcut((Join-Path $destination 'Boveda Personal.lnk'))
    $shortcut.TargetPath = $exe
    $shortcut.WorkingDirectory = Split-Path $exe
    $shortcut.Description = 'Lanzador nativo de Bóveda Personal'
    $shortcut.Save()
  }
  @{ status = 'completo'; finished_at = (Get-Date).ToString('o'); exe = $exe } | ConvertTo-Json | Set-Content -Encoding UTF8 $statusFile
} catch {
  @{ status = 'error'; finished_at = (Get-Date).ToString('o'); error = $_.Exception.Message } | ConvertTo-Json | Set-Content -Encoding UTF8 $statusFile
}
