# Bóveda Desktop

Lanzador Windows nativo. Al abrirse pide permiso antes de iniciar panel local, Ollama, Tailscale y la revisión de IA. Solicita elevación de Windows porque Tailscale es un servicio del sistema. Si se confirma, muestra el panel en WebView2 sin barra de URL, pestañas ni extensiones del navegador.

Compilar desde esta carpeta:

```powershell
cargo build --release
```

El ejecutable queda en `target\release\boveda-desktop.exe`.
