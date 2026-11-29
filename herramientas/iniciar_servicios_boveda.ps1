param([switch]$EjecutarRevision)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$result = [ordered]@{ panel = 'sin iniciar'; ollama = 'sin iniciar'; tailscale = 'sin iniciar'; revision = 'omitida' }

function Test-LocalPort([int]$Port) {
  return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-LocalPort 4320)) {
  $pythonw = Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\pythonw.exe'
  if (-not (Test-Path $pythonw)) { $pythonw = 'pythonw.exe' }
  Start-Process -FilePath $pythonw -ArgumentList (Join-Path $root 'herramientas\panel.py') -WorkingDirectory $root -WindowStyle Hidden
  $result.panel = 'iniciado'
} else { $result.panel = 'activo' }

if (-not (Test-LocalPort 11434)) {
  $ollama = Join-Path $env:LOCALAPPDATA 'Programs\Ollama\ollama.exe'
  if (Test-Path $ollama) {
    $env:OLLAMA_MODELS = 'D:\Ollama\Models'
    Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden
    $result.ollama = 'iniciado'
  } else { $result.ollama = 'no instalado' }
} else { $result.ollama = 'activo' }

try {
  $service = Get-Service -Name 'Tailscale' -ErrorAction Stop
  if ($service.Status -ne 'Running') { Start-Service -Name 'Tailscale'; $result.tailscale = 'iniciado' }
  else { $result.tailscale = 'activo' }
} catch { $result.tailscale = 'requiere inicio manual' }

for ($attempt = 0; $attempt -lt 12 -and -not (Test-LocalPort 4320); $attempt++) { Start-Sleep -Seconds 1 }
if ($EjecutarRevision -and (Test-LocalPort 4320)) {
  try {
    Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:4320/api/second-brain/run' -ContentType 'application/json' -Body '{}' | Out-Null
    $result.revision = 'ejecutada'
  } catch { $result.revision = 'pendiente' }
}

$result | ConvertTo-Json -Compress
