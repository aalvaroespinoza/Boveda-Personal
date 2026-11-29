# Verificación visual de Bóveda OS

Fuente: [Bóveda OS publicada por el usuario](https://sites.google.com/view/bveda-os-sistema-operativo-per/full-page-embed) y el fragmento local de la revisión final. Implementación: [panel local de la bóveda](http://127.0.0.1:4320/#inicio).

Se compararon las capturas de Inicio en el navegador integrado a 1280 px de ancho y en móvil con la ventana solicitada de 390 × 844 px. La captura del panel móvil detectó 391 px de ventana y 385 px de contenido útil. La comparación excluye la cabecera blanca y los controles flotantes de Google Sites. No se escaló la captura y los datos de ambas pantallas son distintos.

- Tipografía, separaciones y jerarquía. El panel reutiliza las clases del embed original, Inter y JetBrains Mono instaladas localmente. Se verificaron la cabecera, la cuadrícula de métricas, la barra agrupada y el formulario de tarea en móvil.
- Color e iconos. Se preservaron las superficies grafito, los botones blancos y los iconos Lucide. Aclarado el texto secundario para lectura. La Agenda usa colores de contexto y puede mostrar colores del calendario principal a partir de la próxima captura con esos metadatos.
- Composición y contenido. La Agenda va a la derecha en escritorio según lo pedido. Tareas y eventos aparece en la barra y Prioritario hoy abre una ventana propia. Los conteos, notas y eventos proceden de las fuentes locales disponibles.
- Interacciones comprobadas. Inicio, prioridades, navegación a Tareas y eventos, cajón de tarea, detalle de un evento de la captura de Calendar, ficha de proyecto con controles de hitos e historial y formulario rápido de Finanzas. La consola no mostró errores durante esas pruebas. El guardado de tarea se ejercitó por separado sobre una bóveda temporal.

Límites de la comparación. El navegador impidió algunos clics dentro del iframe publicado. Sus estados se revisaron a partir del HTML recuperado y las interacciones del panel local. No se probaron escrituras en la cuenta de Google ni en el registro financiero real.

final result: passed
