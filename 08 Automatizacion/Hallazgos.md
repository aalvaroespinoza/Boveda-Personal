# Hallazgos de automatización

Registrar fecha, tarea, resultado observado, fuente, qué funcionó y qué debe cambiar en la próxima ejecución.

## 2026-11-29 · IA local con Qwen3

- En la plantilla instalada de `qwen3:4b`, la apertura incondicional de `<think>` ignoraba la intención de respuestas directas y podía agotar 256 tokens sin contenido final. Para un chat breve, ChatML local explícito con `<think>` ya cerrado, limpieza del cierre residual y límites de 2.048 tokens de contexto/256 de salida produjo una respuesta directa en 1,87 s. Verificado contra `127.0.0.1:11434` y `/api/second-brain/chat`; no se usaron servicios externos.

## 2026-11-27 · Verificación responsive del panel local

- Los campos HTML nativos `date` y `time` exponen los selectores del sistema en el navegador móvil y tablet; combinarlos con accesos rápidos mantiene la carga ágil sin incorporar una dependencia adicional. Comprobado visualmente en el panel local a 393×852 y 1024×768.

- En un cronograma compuesto por franjas horarias, insertar el marcador de hora actual antes de la franja vigente mantiene su lectura estable aunque cambie la altura de los bloques de tareas. Comprobado en Agenda local con el marcador “Ahora · 18:32”.

- El límite de 1023 px excluía tablets horizontales comunes y devolvía el sidebar de escritorio; extender el rail y los layouts divididos hasta 1279 px recupera ancho útil sin pasar a la composición de escritorio amplio. Comprobado a 1194×834.
- El endpoint local `/api/project` ya creaba notas de proyecto válidas, pero no estaba expuesto en la vista Proyectos; conectar las capacidades ya disponibles a una acción principal evita que queden ocultas para la persona usuaria.
- En tablet, comprimir toda la navegación a iconos reduce contexto; una barra lateral compacta con etiquetas es más útil, y los paneles simultáneos deben activarse solo cuando su ancho mínimo sigue siendo legible.

## 2026-11-27 · Altas en Google desde Bóveda OS

- El conciliador de Google Tasks está programado en Windows y las tres tareas registradas coincidieron con la última conciliación. Calendar tenía cliente OAuth pero carecía de permiso de escritura. La solicitud local con PKCE quedó comprobada sin conceder el permiso. Las pruebas aisladas verificaron que reusar el identificador del evento evita reenviar un alta como un evento distinto.

## 2026-11-27 · Portado de Bóveda OS

- Tras retirar la interfaz anterior, se comprobó en el navegador que una redirección de /panel.html hacia / conserva el fragmento del marcador. Finanzas conservó su destino y el fragmento histórico de captura se abrió en Bandeja de Entrada.

- El embed publicado de Google Sites contiene el HTML completo codificado en el atributo de la incorporación. El archivo local aportado solo contiene fragmentos de la revisión posterior. Comparar ambos permitió conservar el diseño literal y recuperar las funciones agregadas, sin inferir estilos a partir de una sola captura.

## 2026-11-26 · Auditoría e implementación inicial

- Resultado comprobado: el colector de Gmail queda configurado para no persistir asunto, remitente ni fecha; la configuración revisable está en herramientas/reglas_gmail.json.
- Resultado comprobado: el colector de YouTube no devuelve fuentes hasta que una persona agregue un canal aprobado con identificador estable y se verifica duración real.
- Resultado comprobado: respaldo.py no produce un ZIP cuando falta una contraseña externa válida o pyzipper.

## 2026-11-26 · Implementación web híbrida (Next.js + Supabase)

- Resultado comprobado: en Next.js App Router el layout y la página de una misma ruta se renderizan en paralelo. Un guard `isSupabaseConfigured()` solo en el layout no evita que la página llame a `createClient()`; hay que guardar también en cada página y en cada API route. Fuente: log de `next start` sin variables y corrección aplicada.
- Resultado comprobado: `next build` genera 16 rutas (incluida `/api/health`) y `next lint` pasa sin advertencias con ESLint 8 + `eslint-config-next` 15.5.29; `next lint` ya está deprecado y conviene migrar al CLI de ESLint antes de Next 16.
- Resultado comprobado: las notas de tareas existentes usan `task_id`/`google_id` que no siempre son UUID. Usar UUIDv5 determinístico por ruta permite sincronizar sin mutar la nota y sin colisiones; el `google_id` original se conserva como texto en la columna remota.
- Resultado comprobado: `python -m unittest discover -s tests` informa 10 pruebas correctas; PowerShell puede mostrar el bloque de stderr como error de comando aunque los tests pasen, así que hay que leer el resumen y `$LASTEXITCODE`.
- Pendiente de comprobar: auth, RLS, migración aplicada, sync real y deploy. No hay credenciales ni proyecto Supabase.
- Resultado comprobado: con Supabase sin configurar, `/api/health` responde 200 con `configured: false`, `authenticated: false` y una pista concreta; no lanza 500 ni inventa datos. `npm run build` compila la ruta y `next start` no escribe errores en stderr. Fuente: prueba local en el puerto 3100.
- Pendiente de comprobar: la causa del fallo reportado después del login. Las tres candidatas son migración no aplicada en el proyecto correcto, falta de `GRANT` para `authenticated`, o sesión/callback inválido. `/api/health` distingue los tres casos, pero no se ejecutó contra un proyecto real.
- Resultado comprobado con el CLI v3.4.0 (`--help`) y la documentación oficial (26-11-2026): el CLI v3 es local por defecto; `supabase db push` necesita `--remote` para el proyecto hosteado y `--yes` en runs no interactivos. `npm install -g supabase` ya no está soportado: usar Scoop, `npx supabase@latest` o una dependencia local. `supabase init` funciona con `supabase/migrations` ya existente y crea `supabase/config.jsonc`. Fuente: CLI v3.4.0 y guía «Migrating to Supabase CLI v3».
- Resultado comprobado: cuando `tailscale status` informa acceso denegado al socket local y `sc query Tailscale` también devuelve error 5 desde una sesión de baja integridad, una comprobación o inicio elevado del servicio permite distinguir permisos del cliente de una caída de red. Tras iniciar el servicio, el estado mostró el nodo Windows y sus pares. Fuente: diagnóstico local del 2026-11-26.

## 2026-11-27 — Logotipo animado y PWA del panel

- Resultado comprobado: anime.js 4 dibuja trazos SVG con `svg.createDrawable`; normaliza cada figura con `pathLength=1` y anima `draw` como `stroke-dasharray`, así que los contornos de una tipografía variable sirven como logotipo sin usar `<text>`.
- Resultado comprobado: los contornos se extrajeron con fontTools y uharfbuzz desde `boveda-inter.woff2` (eje `wght` 100–900). `instantiateVariableFont` produjo un TTF que HarfBuzz no pudo abrir; en cambio, `getGlyphSet(location={'wght': 600})` y `Font.set_variations` funcionaron sobre el archivo original.
- Resultado comprobado: anime.js 4 pausa las animaciones cuando la pestaña está oculta (`engine.pauseOnDocumentHidden`), por lo que una animación iniciada en segundo plano no avanza hasta mostrarla.
- Resultado comprobado: en iOS la instalación usa `apple-touch-icon` y el manifiesto, pero el service worker solo se registra en contexto seguro; el acceso por IP de la red en HTTP no habilita la caché sin conexión. El panel escucha en 127.0.0.1, así que la instalación práctica es por el nombre HTTPS de Tailscale.
