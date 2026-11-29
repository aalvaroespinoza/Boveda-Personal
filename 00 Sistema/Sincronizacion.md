# Sincronización

## Obsidian
La bóveda nueva debe configurarse con Remotely Save en Windows, HarmonyOS e iPhone usando **un destino remoto nuevo y exclusivo**. No copiar credenciales de otra bóveda ni mezclar dos servicios de sincronización. Antes de usarla a diario, probar una nota y un adjunto en los tres dispositivos.

## Tareas
Google Tasks y las notas de tareas en `06 Tareas` se concilian solo cuando la persona pulsa **Sincronizar Tasks** en el panel local. Las ediciones móviles llegan a Windows mediante Remotely Save. Mientras Windows esté apagado, los cambios pueden quedar pendientes. Cada tarea conserva `task_id` y `google_id`. Si un mismo campo cambia en ambos lados, se genera un conflicto para revisión; jamás se sobreescribe silenciosamente.

La API de Google Tasks admite fecha sin hora. Bloques horarios y eventos se gestionan en Google Calendar. Los recordatorios antiguos de Apple no se migran.

## Eventos desde Bóveda OS

- En Tareas y eventos, **Nueva tarea** guarda una nota en 06 Tareas. **Sincronizar Tasks** lleva el título, la fecha y el estado a la lista Obsidian Personal cuando la persona lo solicita.
- **Nuevo evento** guarda una solicitud privada en la PC. El panel la envía al calendario principal de Google con fecha, hora, duración y color. Si se deja la hora vacía, es un evento de todo el día.
- La primera vez, abrir Bóveda OS en la PC que ejecuta el servidor y pulsar **Conectar Google Calendar** en Tareas y eventos. Elegir la cuenta que usa la bóveda y aprobar el permiso en Google. El token de Calendar se guarda por separado de los otros tokens, fuera de la bóveda.
- El estado de cada evento se puede consultar desde el panel. Una confirmación incierta se reintenta con el mismo identificador. Las modificaciones posteriores en Google se consultan en la captura de Calendar existente.

Contrato local. El formulario de eventos envía POST a /api/calendar/events con id de intención, título, fecha, hora opcional, duración en minutos, color y descripción. La respuesta 202 confirma guardado local. /api/calendar/status informa si Calendar está autorizado y si cada envío está pendiente, confirmado o en revisión.

## Copias de seguridad
Remotely Save sincroniza; no sustituye un respaldo recuperable. Mantener copias periódicas fuera del destino remoto de sincronización. No subir finanzas a repositorios públicos.
