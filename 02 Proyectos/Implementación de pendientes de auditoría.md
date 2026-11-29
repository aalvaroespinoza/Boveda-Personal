---
id: pro-implementacion-pendientes-auditoria
tipo: proyecto
estado: en_curso
area: "[[00 Sistema/Plan maestro]]"
creado: 2026-11-26
origen: "Auditoría y pendientes"
revisado: 2026-11-29
fuentes:
  - "[[00 Sistema/Plan maestro]]"
---
# Implementación de pendientes de auditoría

## Resultado buscado

Que los mecanismos técnicos de la bóveda sean seguros y verificables, y que los pendientes que requieren evidencia personal o acceso externo permanezcan explícitos.

## Estado actual

Actualización de Codex del 29-11-2026. El lanzador nativo ahora incorpora el icono visual de Bóveda Personal tanto en la ventana como en el ejecutable de Windows. El recurso `.ico` se genera localmente desde el icono PWA mediante un script reproducible. Verificación: `cargo check` correcto.

Actualización de Codex del 29-11-2026. Se publicó en GitHub el commit `9227fe3` con los cambios nuevos: panel y Segundo Cerebro, app nativa, scripts de operación, pruebas, PWA, vistas web y registros de automatización. Las cachés compiladas de Python se excluyeron del control de versiones; el código fuente y sus activos sí se incorporaron. La persona autorizó explícitamente incluir los registros derivados de Gmail y Calendar (identificadores, enlaces y títulos de agenda); `origin/main` quedó actualizado.

Actualización de Codex del 29-11-2026. Se redujo la latencia de IA local. Causa comprobada: la plantilla instalada de `qwen3:4b` abría `<think>` de forma incondicional, por lo que consumía la respuesta en razonamiento y la interfaz esperaba hasta terminar. El chat ahora usa ChatML local explícito con razonamiento cerrado y elimina ese residuo antes de mostrar la respuesta. Prueba del endpoint real: respuesta directa en español en 1,87 s, frente a la generación anterior que agotaba 256 tokens de razonamiento sin respuesta final. Verificación: 4 pruebas correctas, compilación Python y sintaxis JavaScript. No se enviaron datos fuera de la PC.

Actualización de Codex del 29-11-2026. Se creó la vista separada `Segundo Cerebro`, distinta de `Máquina & Agentes`. Integra un panel local-first de radar de contexto, proyectos en foco, cola de investigaciones aprobadas y conversación con el modelo local. Las propuestas, el contexto de proyectos y las solicitudes que muestra provienen del estado real del panel; los controles mantienen la aprobación explícita antes de cualquier acción. Se actualizó el caché PWA a v13. Verificación técnica: sintaxis JavaScript/Python correcta y 7 pruebas correctas. Pendiente: revisión visual en la aplicación nativa.

Actualización de Codex del 29-11-2026. Se incorporó el patrón de acciones aprobables para la IA local: las propuestas ahora distinguen analizar, preparar tarea, pedir investigación, posponer y descartar. Pedir investigación abre un diálogo con objetivo editable y confirmación explícita; al aprobar, queda registrada como `investigación pendiente` local y no realiza llamadas web hasta configurar una fuente autorizada. Descartar también solicita confirmación. Se verificaron sintaxis Python/JavaScript y 7 pruebas locales; no se consultaron fuentes externas ni se crearon tareas.

Actualización de Codex del 29-11-2026. Se diagnosticó el error de interfaz “NetworkError when attempting to fetch resource.”: el panel local no tenía listener en `127.0.0.1:4320`, por lo que las peticiones de Proyectos no alcanzaban la API. Se inició únicamente `herramientas/panel.py`; `/api/health` volvió a responder y `/api/dashboard` entregó el proyecto disponible. No se ejecutó revisión de IA, sincronización ni operación externa.

Actualización de Codex del 29-11-2026. Modelo local instalado y verificado: Ollama reconoce `qwen3:4b` (Q4_K_M, 4.0B parámetros) en `D:\Ollama\Models`, con 2,50 GB en disco. La primera carga usó aproximadamente 2,34 GB de VRAM de la RTX 2050 y una prueba mínima mediante `http://127.0.0.1:11434/api/generate` devolvió una respuesta. No se envió contenido de la bóveda fuera de la PC. Quedó preservada, sin modificar, una copia paralela preexistente bajo el perfil de usuario.

Actualización de Codex del 28-11-2026. Diagnóstico de Máquina & Agentes: la vista actual no razona sobre prioridades; lista todas las líneas con guion de `08 Automatizacion/Hallazgos.md` y muestra las últimas 12 entradas de actividad. No asigna evidencia, relevancia, caducidad, decisión, responsable ni posibilidad de descartar. Antes de rediseñarla se acordará el modelo de segundo cerebro y qué agente, fuente y permisos intervienen.

Actualización de Codex del 28-11-2026. Para el diseño del segundo cerebro se acordó incluir Gmail como fuente de señales, junto con Diario, tareas, proyectos, Agenda/Calendar y actividad local; Hacking queda excluido. Gmail mantiene por ahora el límite vigente de privacidad: categoría, motivo de regla y enlace, sin persistir asunto, remitente ni fecha. Las propuestas se dividirán por secciones, pero la interrupción se reservará para lo urgente.

Actualización de Codex del 28-11-2026. Se acordó que el informe diario se intente generar a las 08:00 y se actualice al abrir el panel. Como las automatizaciones son locales de Windows y requieren sesión activa, si la PC está apagada el informe deberá generarse al próximo inicio y mostrar su hora real. Al aprobar una sugerencia, se abrirá un formulario precargado antes de crear una tarea o recordatorio. La evaluación de análisis de contenido de Gmail queda posterior a una decisión de privacidad y cifrado; no se amplía la captura actual.

Actualización de Codex del 28-11-2026. Se confirmó que una ejecución diaria omitida se recuperará automáticamente al abrir el panel, marcada como pendiente recuperado. El análisis de Gmail y del resto de fuentes deberá ejecutarse localmente; no se enviará contenido a una IA externa. El informe combinará una narrativa breve de lo ocurrido con secciones operativas. Falta definir el modelo local según el hardware disponible, la vida de las propuestas y las reglas de reaparición.

Actualización de Codex del 28-11-2026. Hardware revisado en modo solo lectura: Lenovo 83GS, i5-12450HX (8 núcleos/12 hilos), 16 GB de RAM, RTX 2050 de 4 GB de VRAM y espacio local suficiente. Propuesta técnica no instalada: probar un modelo local cuantizado de 4B para síntesis y razonamiento breve, con contexto acotado y procesamiento por lotes; usar un modelo menor si la latencia no resulta cómoda. No se instalaron modelos ni se enviaron datos.

Actualización de Codex del 28-11-2026. Se configuró la ubicación de modelos de Ollama para `D:\Ollama\Models` y se intentó instalar el ejecutable oficial en `D:\Ollama`, con firma válida. La instalación no llegó a materializarse: Windows mantiene bloqueado el instalador descargado y no existe un registro ni ejecutable de Ollama en las rutas comprobadas. No se desactivó Defender, no se forzó el proceso y no se descargó ningún modelo. Pendiente: liberar el bloqueo desde Windows y repetir una única instalación verificable.

Actualización de Codex del 28-11-2026. Primera entrega local de Máquina & Agentes: propuestas con motivo, evidencia y ciclo de vida (preparar tarea, conversar, posponer o descartar); ninguna acción se ejecuta sin confirmación. El chat está preparado para usar exclusivamente Ollama en `127.0.0.1` cuando el modelo exista; mientras tanto informa su indisponibilidad sin enviar contenido fuera de la PC. Se agregó el acceso directo de Inicio de Windows `Boveda Personal - Consentimiento IA`: abre una bienvenida al iniciar sesión, pero no analiza nada hasta que la persona elige una revisión. El índice amplio de carpetas y el grafo completo quedan pendientes de configurar explícitamente; Hacking, finanzas y datos sensibles siguen excluidos.

Actualización de Codex del 28-11-2026. Se añadió un espacio visual de conversación general en Máquina & Agentes, independiente de las propuestas; permite pensar, pedir planes o cuestionar hipótesis sin crear tareas ni modificar notas. Las conversaciones contextuales desde cada propuesta se conservan. Ambas rutas consultarán sólo el modelo local cuando exista y declaran su indisponibilidad sin transferir contenido externo.

Actualización de Codex del 28-11-2026. Se añadió la vista separada `IA local` en la barra lateral. Es una conversación libre con identidad visual propia y no usa propuestas, notas ni datos de la bóveda como contexto. Mantiene la misma garantía: sin modelo instalado no se transfiere contenido; al instalar Ollama, responderá desde esta PC y sin acciones automáticas.

Actualización de Codex del 28-11-2026. La vista `IA local` se rediseñó como conversación: historial con burbujas, acciones de inicio, compositor compacto sin redimensionador expuesto, foco visible y envío por Enter (Mayús+Enter agrega línea). Se agregó `Abrir ChatGPT` a la barra lateral y al encabezado como enlace externo claro; no se presenta como parte del modelo local. Se actualizó el caché PWA a v11. La automatización de navegador no pudo abrir la ventana de Firefox por una limitación de política, por lo que esta iteración se validó con pruebas, sintaxis y revisión estática, no con una falsa comprobación visual.

Actualización de Codex del 28-11-2026. Inicio incorpora una franja compacta de IA debajo de los indicadores, con acceso a la conversación local y enlace externo a ChatGPT. Es un atajo secundario: conserva la prioridad visual y espacial de tareas, agenda y prioridades. Caché PWA actualizado a v12.

Actualización de Codex del 28-11-2026. Se retiraron los accesos de Inicio de Windows que lanzaban el panel local y Ollama: no deberán iniciarse al encender la PC. Se creó el coordinador `herramientas/iniciar_servicios_boveda.ps1` y el proyecto Rust `apps/boveda-desktop`: la aplicación nativa solicitará confirmación y sólo con “Sí” iniciará panel, Ollama, Tailscale y la revisión, para mostrar Bóveda en WebView2 sin URL, pestañas ni extensiones. Rust quedó instalado; Build Tools de C++ continúa instalándose y todavía impide producir el `.exe` y su acceso directo. Tailscale permanece configurado en inicio automático porque Windows denegó el cambio de servicio desde esta sesión; el lanzador pedirá elevación para controlarlo cuando compile.

Actualización de Codex del 28-11-2026. Se inició `herramientas/finalizar_boveda_desktop.ps1` en segundo plano. Espera hasta 60 minutos a Build Tools, compila el lanzador Rust, y sólo si existe el `.exe` crea accesos `Boveda Personal` en Escritorio e Inicio; guarda el resultado en `08 Automatizacion/Segundo cerebro/build-status.json`. El acceso de Inicio inicia sólo el lanzador nativo: los servicios siguen detrás de su confirmación.

Actualización de Codex del 28-11-2026. Build Tools finalizó y se compiló `apps/boveda-desktop/target/release/boveda-desktop.exe`. Se crearon accesos `Boveda Personal` en Escritorio e Inicio. El lanzador nativo muestra el consentimiento antes de iniciar panel, Ollama, Tailscale y revisión; la ventana usa WebView2 y no muestra URL, pestañas ni extensiones. Se verificó la existencia del binario y ambos accesos. Tailscale conserva inicio automático por una denegación previa de Windows; el ejecutable incluye manifiesto de elevación para poder controlarlo cuando se abra.

Actualización de Codex del 28-11-2026. Se retiró, a solicitud de la persona, el objeto geométrico central de Inicio junto con su cuadro, controles, script y recurso estático. El tablero vuelve a dos columnas: Tareas ocupa la principal y Agenda la secundaria. Las tarjetas y sus accesos se mantienen.

Actualización de Codex del 28-11-2026. Se retiró, a solicitud de la persona, el portal de pantalla completa con rombo de Inicio. Inicio vuelve a comenzar directamente en el tablero operativo; se conservaron las tarjetas y sus interacciones. Se comprobó que ya no quedan referencias al portal en la página servida.

Actualización de Codex del 27-11-2026. Las tarjetas operativas de Inicio tienen entrada y salida escalonada y suave; los cuatro indicadores, Prioritario hoy, Tareas de hoy y Agenda de hoy abren sus vistas o detalle desde controles accesibles. En móvil, Tareas precede al objeto central y Agenda; en tablet el objeto ocupa una fila completa y los dos paneles de trabajo comparten la siguiente, para preservar espacio de edición. La apertura de Agenda se verificó desde su tarjeta.

Actualización de Codex del 27-11-2026. En Inicio, la barra lateral se inicia retraída en escritorio y tablet y deja un tirador de borde accesible. Se revela con desplazamiento descendente, proximidad al borde izquierdo, el tirador o `Ctrl+Mayús+B`; al navegar a una vista operativa recupera la barra completa. El rail de móvil conserva su comportamiento y se verificó la navegación a Agenda.

Actualización de Codex del 27-11-2026. Se corrigió la navegación de tablet: barra lateral compacta con texto en vez de rail de íconos y paneles divididos solo desde 960 px para evitar composiciones estrechas.

Actualización de Codex del 27-11-2026. La vista Proyectos incluye el CTA “Nuevo proyecto” y un formulario breve que crea la nota base mediante la API local existente; se validó sintaxis sin crear datos de prueba.

Actualización de Codex del 27-11-2026. En tablet (768–1279 px) el sidebar pasa a rail de íconos y las vistas productivas conservan paneles divididos; la Agenda fue verificada a 1194×834 con cronograma y tareas sin hora simultáneos.

Actualización de Codex del 27-11-2026. Agenda incorpora una línea de hora actual con etiqueta “Ahora”, visible solamente al consultar el día presente y actualizada cada minuto con hora de Buenos Aires.

Actualización de Codex del 27-11-2026. El panel local incorporó una jerarquía más limpia para los textos secundarios, programación de tareas con selector nativo de fecha/hora y accesos rápidos, navegación móvil con Tareas antes de Proyectos, y división útil de Agenda en tablet. Se verificó visualmente en iPhone 15 simulado y tablet. No se tocaron registros ni servicios externos.

Actualización de Codex del 27-11-2026. La duración de Nuevo evento se elige en un selector de minutos y horas.

Actualización de Codex del 27-11-2026. Nuevo evento muestra una paleta visual con etiquetas de color y conserva el vínculo con los colores de Google Calendar.

Actualización de Codex del 27-11-2026. Máquina & Agentes muestra hallazgos y actividad de la bóveda. Permite revisar un hallazgo como nueva tarea y ejecutar el recolector de métricas locales desde el panel. La primera corrida desde el botón queda pendiente de revisión.

Actualización de Codex del 27-11-2026. Bóveda OS permite crear tareas para la conciliación existente de Google Tasks y encolar altas en el calendario principal de Google con horario y color. Los formularios, la cola y la generación de consentimiento OAuth se verificaron. Falta autorizar Calendar y comprobar el primer envío real.

Actualización de Codex del 27-11-2026. Bóveda OS es la interfaz del panel de 4320. Cuentas y conciliación, Actividad de fuentes y Adjuntos ya están integrados. Se retiraron los archivos de la interfaz anterior. Los marcadores de esa interfaz llegan al panel actual.

Estructura, configuración diaria, plantillas, privacidad por defecto, curaduría de fuentes, estados de sincronización y respaldo cifrado preparados. No se declararon completas pruebas externas ni se cargaron datos personales o financieros.

El panel local recibió una renovación visual inspirada en patrones iOS. La publicación sin PC requiere migrar el almacenamiento y autenticación; ver [[00 Sistema/Migración web · Vercel y Supabase]].

La app web híbrida quedó implementada en `web/` (Next.js + Supabase), con migración SQL, sincronizador local `herramientas/sync_supabase.py` y pruebas. Compila, pasa lint y 10 pruebas unitarias; sin Supabase configurado muestra una guía de configuración y no datos ficticios. Falta crear el proyecto Supabase, aplicar la migración, probar auth/RLS/sync reales y desplegar en Vercel.

Se reportó un fallo después del login sin mensaje concreto. Se agregó `/api/health` para distinguir variables faltantes, sesión inválida, tablas ausentes y permisos; las páginas ahora muestran código y pasos, y el callback devuelve el motivo a `/login`. También se agregó `202611260002_explicit_grants.sql` con GRANT explícitos para `authenticated`, revocación de `anon` y recarga del esquema. La causa exacta sigue sin confirmar hasta probar contra el proyecto real.

## Próximo paso

Continuar con la revisión visual pendiente de Segundo Cerebro en la aplicación nativa.

Recargar Bóveda Personal y comprobar Proyectos tras la recuperación del panel local. Después, abrir `Segundo Cerebro` para revisar en escritorio y móvil el radar, la cola de investigación y la conversación. Confirmar el consentimiento para probar la conversación `IA local`, el diálogo de solicitud de investigación y la vida de las propuestas. Elegir luego la fuente web autorizada para ejecutar solicitudes pendientes. El lanzador nativo, sus accesos y `qwen3:4b` ya están preparados.

Revisar el tablero simplificado en escritorio y móvil; no hay elementos geométricos pendientes en Inicio.

Recargar Inicio en tablet y celular para revisar la densidad de las tarjetas con tareas reales; conservar el orden de trabajo antes que la figura central si resulta más rápido para el uso diario.

Recargar Inicio en escritorio y tablet para comprobar el gesto de borde y la apertura al desplazarse; ajustar el umbral solo si interfiere con el trabajo habitual.

Confirmado el 27-11-2026: se puede publicar la interfaz en Vercel y conservar los cambios en Supabase mientras la PC está apagada. Al iniciar Windows, el sincronizador local debe ejecutarse primero en modo de revisión y luego conciliar los cambios aprobados con el Markdown local; no se debe escribir directamente en el disco efímero de Vercel. Para activarlo faltan la cuenta/proyecto de Supabase, sus credenciales y autorización explícita para configurar el despliegue y la tarea de inicio.

Automatizaciones locales vigentes: resumen diario a las 08:00; captura de fuentes Google a las 08:05; respaldo a las 20:00. Google Tasks se sincroniza manualmente desde el panel. `sync_supabase.py` no tiene una tarea programada todavía porque la integración remota sigue sin configurar.

Actualización de Codex del 27-11-2026. Se eliminó la tarea automática de Google Tasks; ahora se ejecuta solo al pulsar “Sincronizar Tasks” en el encabezado de Tareas y eventos. Las otras tareas programadas quedaron ocultas y usan `pythonw.exe`, sin consola visible. El panel local reiniciado con `pythonw.exe` responde correctamente en `/api/health`; no se ejecutó una sincronización real durante la verificación.

Actualización de Codex del 27-11-2026. En iPhone, la navegación pasó de barra inferior a un rail lateral persistente de 64 px con íconos; las etiquetas se mantienen disponibles para lectores de pantalla. El contenido conserva el ancho restante y el menú desplegable queda oculto en móvil.

Actualización de Codex del 27-11-2026. Tras revisar una grabación de iPhone, la PWA pasó a tener tres composiciones en una única aplicación: iPhone usa un rail de 56 px que se despliega al tocar su icono superior; tablet mantiene lateral compacto con etiquetas; escritorio conserva la lateral completa. Se eliminó la compensación doble de la cabecera segura que desplazaba el inicio de la página, se compactaron los controles de la cabecera y se bloqueó el desborde horizontal. Pendiente: revisión visual en iPhone tras recargar la PWA.

Actualización de Codex del 27-11-2026. Adjuntos ahora abre un editor de nota antes de persistir: tanto el selector como soltar un archivo válido en cualquier vista cargan título sugerido, descripción, proyecto, estado, origen, revisión, fuentes y transcripción. El original y la nota se crean juntos solo al confirmar. Se sumaron carga inicial, indicadores de trabajo por acción y estados honestos del adjunto; respetan reducir movimiento. Verificación: endpoint y recurso UI servidos por el panel, prueba de persistencia aislada correcta. Pendiente: comprobar el gesto de arrastre y selector en iPhone real.

Revisar y aislar la falla existente de `test_replaying_form_reuses_the_intent` en la integración de Calendar antes de una próxima modificación de esa cola; no corresponde a la renovación visual.

Revisar las vistas secundarias durante el uso del panel. Los controles y la navegación se verificaron sin modificar registros reales.

Registro de Codex del 27-11-2026. El panel principal en `http://127.0.0.1:4320/#inicio` usa el HTML de Bóveda OS recuperado del Google Sites del usuario. Integra agenda, prioridades, edición de tareas, proyectos con hitos e historial, captura rápida y borradores financieros. Verificado en navegador de escritorio y móvil. Está pendiente comprobar una sincronización real después de la siguiente ejecución de Google Tasks y Calendar. La captura actual de Calendar es de solo lectura.

Asignar fecha a las tareas que deban aparecer en Agenda y revisar el panel local en `http://127.0.0.1:4320/#inicio`: la estética fue adaptada a la referencia proporcionada y las interacciones de Inicio, detalle de proyectos y Agenda se verificaron en el navegador. El proceso Python que lo escuchaba estaba colgado y fue reiniciado; `/api/health` y `/api/dashboard` responden 200. Si se retoma la web móvil/Supabase, conectar un proyecto Supabase real: actualmente no existe `web/.env.local` ni están disponibles las variables públicas, por lo que esa app no puede autenticar ni mostrar datos. Con el proyecto, abrir `/api/health` después de iniciar sesión y actuar según el resultado: si faltan tablas, aplicar `supabase db push --yes --remote`; si faltan permisos, aplicar `202611260002_explicit_grants.sql`; si no hay sesión, revisar las Redirect URLs y el navegador del magic link. Después, probar auth/RLS con un segundo usuario y correr `sync_supabase.py --dry-run` antes de publicar en Vercel. La conexión de Google Calendar requiere autorización y credenciales explícitas; la Agenda hoy solamente prepara la clasificación por colores. En paralelo sigue pendiente definir el cifrado y la contraseña de respaldo.

## Decisiones

- [[00 Sistema/Privacidad de capturas externas]] fija la captura de Gmail sin metadatos sensibles mientras Dropbox no tenga cifrado decidido.
- La web usa Supabase como fuente operativa y Markdown/CSV local como archivo y contexto; el sync es por comando y nunca borra ni sobrescribe en silencio.
- Finanzas, adjuntos financieros, Gmail histórico y `Hacking/` quedan fuera del alcance de la migración web.

## Fuentes y archivos

- [[00 Sistema/Plan maestro]]
- Auditoría externa del 26-11-2026 proporcionada por el usuario.
- `web/README.md`, `supabase/migrations/202611260001_initial_schema.sql`, `supabase/migrations/202611260002_explicit_grants.sql`, `web/app/api/health/route.ts`, `herramientas/sync_supabase.py` y `tests/test_sync_supabase.py`.

## Historial breve

- 2026-11-26: implementación técnica inicial y registro de pendientes bloqueados.
- 2026-11-26: app web Next.js + Supabase, migración SQL, sincronizador y pruebas creados; build, lint y tests verificados localmente. Pendiente de credenciales, migración aplicada y deploy.
- 2026-11-26: diagnóstico posterior al login (`/api/health`, errores accionables, callback visible) y migración de GRANT explícitos. Build de 16 rutas verificado; causa del fallo original pendiente de confirmar contra Supabase real.
- 2026-11-26: navegación ampliada sin datos de prueba: detalle por proyecto, prioridades de Inicio con vista filtrada y Agenda de calendario único por colores de contexto. Build de 18 rutas, typecheck y lint correctos. Se inició Tailscale con privilegio elevado y su estado volvió a listar los pares; falta probar conectividad desde otro dispositivo.
- 2026-11-27: identidad "Bóveda Personal" (logotipo SVG animado con anime.js 4) y PWA para iPhone/iPad (manifiesto, iconos, service worker). Verificado en 127.0.0.1 y en el nombre HTTPS de Tailscale; pendiente instalar desde los dispositivos.
- 2026-11-27: renovación responsive del panel local: metadatos secundarios compactados, programación con fecha/hora nativas, orden móvil Tareas → Proyectos y Agenda dividida para tablet. Sintaxis correcta y validación visual en 393×852 y 1024×768; una prueba preexistente de Calendar falla fuera de este alcance.
- 2026-11-27: Agenda diaria incorporó una línea de hora actual, validada visualmente en el panel local. Se actualiza por minuto y no aparece para días distintos de hoy.
- 2026-11-27: breakpoint de tablet extendido hasta 1279 px para conservar rail compacto y trabajo dividido en orientación horizontal; Agenda validada a 1194×834.
- 2026-11-27: se expuso el flujo existente de alta de proyectos con CTA y formulario en la vista Proyectos; sintaxis verificada sin crear datos de prueba.
- 2026-11-27: navegación de tablet corregida a barra lateral compacta con texto; el split productivo se limita a ≥960 px para conservar legibilidad.
