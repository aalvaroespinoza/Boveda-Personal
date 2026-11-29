$ErrorActionPreference = 'Stop'

# Se ejecuta al iniciar sesión. Sólo abre la pantalla de consentimiento;
# nunca ejecuta el análisis ni lee fuentes por sí mismo.
$panelUrl = 'http://127.0.0.1:4320/?startup=1#maquina'
for ($attempt = 0; $attempt -lt 12; $attempt++) {
    try {
        Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 'http://127.0.0.1:4320/api/health' | Out-Null
        Start-Process $panelUrl
        exit 0
    } catch {
        Start-Sleep -Seconds 2
    }
}
exit 1
