param(
  [string]$Source = "$PSScriptRoot\..\..\herramientas\icon-512.png",
  [string]$Destination = "$PSScriptRoot\assets\boveda.ico"
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Destination) | Out-Null
$bitmap = [System.Drawing.Bitmap]::new($Source)
try {
  $scaled = [System.Drawing.Bitmap]::new(256, 256)
  try {
    $graphics = [System.Drawing.Graphics]::FromImage($scaled)
    try { $graphics.DrawImage($bitmap, 0, 0, 256, 256) }
    finally { $graphics.Dispose() }
    $icon = [System.Drawing.Icon]::FromHandle($scaled.GetHicon())
    try {
      $stream = [System.IO.File]::Create($Destination)
      try { $icon.Save($stream) }
      finally { $stream.Dispose() }
    } finally { $icon.Dispose() }
  } finally { $scaled.Dispose() }
} finally { $bitmap.Dispose() }
