# Taller V2 · Nanotronics

La rama `feature/nano-v2` se publica como un solo servicio desde el Dockerfile de la raíz. El frontend se sirve desde el mismo dominio que la API. El código anterior sigue desplegado por separado desde main.

## Operación

- Usa la cuenta habitual. La V2 consulta y modifica las órdenes reales de la V1. Cambios desde V1 se vuelven a consultar cada minuto con la pestaña activa. La V1 puede requerir recarga para ver movimientos de V2.
- **Reparaciones** muestra órdenes abiertas y entregas de los últimos 14 días. Usa **Historial completo** o busca al cliente para incluir entregas anteriores. **Cargar más** amplía la consulta actual.
- En una reparación entra a **Taller**. Registra marca, modelo y serie. Guarda el expediente para consultar otras visitas con esa serie. El historial por teléfono compara el valor registrado y puede agrupar a personas que comparten número. Cada lista muestra hasta 30 visitas.
- Escribe la propuesta que leerá el cliente, el valor total y los días de garantía. Guarda la ficha. **Generar enlace privado** reemplaza el enlace anterior. Comparte el enlace por WhatsApp solo después de comprobar el número y el texto. No se envía nada automáticamente.
- Quien tenga el enlace puede consultar el estado y responder una vez a la propuesta pendiente. El enlace dura siete días. Cambiar equipo, precio, garantía o propuesta reinicia la decisión y anula el enlace. Revocar el enlace detiene el acceso, conservando la decisión registrada. La respuesta acredita uso del enlace, no identidad ni firma digital.
- Registra repuestos por cantidad y costo unitario en pesos. La contribución descuenta repuestos y mano de obra del valor final o, si falta, de la propuesta. No descuenta impuestos ni costos indirectos. La referencia de Alegra es texto libre. No hay emisión ni sincronización de facturas.
- Al entregar, registra pruebas y conformidad. Imprime un acta desde la pestaña Taller. Para un reingreso, crea una nueva orden y anota como origen el número de la anterior.
- La consulta opcional a Gemini incluye marca, modelo, síntoma actual y los últimos cinco problemas del mismo serial. Revisa el texto antes de confirmar. La respuesta requiere validación técnica.

## Rutina del equipo

1. En **Inicio** abre los vencidos o filtra las órdenes sin responsable. En **Mi trabajo** cada persona ve sus compromisos ordenados por plazo. La primera acción se deduce de la columna y vence a las 18 h de Bogotá del día límite. Confirma el responsable y ajusta el plazo en **Operación**.
2. Registra la ubicación y los accesorios. La etiqueta QR abre la orden interna con inicio de sesión. Usa **Custodia** para verificar físicamente los pendientes cada día. El QR es distinto del enlace temporal para clientes.
3. Abre una orden en **Etapas** y avanza desde **Operación**. Las etapas de diagnóstico, autorización, repuesto, reparación y calidad comparten la columna de diagnóstico en V1. Las devoluciones requieren motivo. Para pasar de calidad a entrega documenta la prueba y las tres verificaciones. Completa las tareas adicionales antes del cierre. V1 sigue teniendo sus propias reglas y puede omitir estos controles.
4. Al guardar la ficha o una operación se identifica al cliente por nombre y teléfono y al equipo por marca y serie. Los registros incompletos pueden quedar separados. No se reasignan expedientes antiguos en bloque.
5. **Finanzas** resume para administración las entregas del período con expediente y valor final. Descuenta mano de obra, repuestos, insumos y transporte registrados. La contribución por hora incluye solo órdenes con minutos. El saldo excluye pagos desconocidos. El panel consulta órdenes abiertas, cierres de 30, 90 o 365 días y garantías vigentes.

## Despliegue y reversión

Railway debe resolver `DATABASE_URL` desde el backend original. Reutiliza su secreto de sesión y configuración de almacenamiento mediante referencias, sin copiar valores al repositorio. En producción la aplicación requiere PostgreSQL y comprueba que exista `repair_cards`. El arranque crea las tablas que falten entre `nano_v2_workshop`, `nano_ops_orders`, `nano_ops_directory` y `nano_ops_events`. No ejecuta Alembic ni ajusta secuencias en producción.

El endpoint `/health/ready` informa disponibilidad de base y almacenamiento. Antes de revertir, conserva un respaldo. Para volver al flujo anterior, usa la URL original y detén solo el servicio V2. Conserva las tablas nuevas. Las órdenes ya modificadas siguen en la base común. Al detener V2 dejan de funcionar sus enlaces.

## Pruebas

GitHub Actions ejecuta Ruff, MyPy, pytest en SQLite, una selección en PostgreSQL temporal y el flujo de taller con Chromium de escritorio y vista móvil. Las pruebas recrean tablas exclusivamente en bases efímeras. No utilices datos de producción en CI.

## Lectura de indicadores

El resumen deduplica órdenes por período. Las intervenciones se atribuyen a quien ejecutó el movimiento. La columna de equipos a cargo usa el responsable guardado en la última transición a listo para entrega de cada orden dentro de la selección. El filtro de técnico limita primero los eventos por actor. Las órdenes antiguas sin captura de responsable se muestran como falta de información. El importe de cierre usa el último evento de entrega del período y solo suma valores capturados en el evento. No equivale a recaudo bancario.

## V2.1 y V2.2 · Prioridades y seguimiento

**Inicio** muestra el volumen de órdenes y **Seguimiento** organiza compromisos. Una misma orden puede tener varias tareas. En Seguimiento puedes filtrar por responsable. Los contadores superiores corresponden al equipo completo. Usa **Configuración** para elegir la pantalla inicial por usuario y dispositivo.

1. Busca con Ctrl + K o ⌘ + K desde la pantalla principal. Funciona por número, nombre, teléfono, serie, ubicación o tarea. Las flechas y Enter permiten abrir uno de los 12 primeros resultados. La búsqueda cubre órdenes abiertas, entregas del último año y garantías vigentes. Para otros cierres usa el historial completo en Reparaciones.
2. **Operación** genera la siguiente acción según la etapa, el bloqueo y la autorización. Usa el técnico asignado si está disponible o señala la falta de responsable. Personaliza el compromiso si acordaste otro plazo. La acción manual dura hasta el cambio de etapa o hasta pulsar **Volver a automático**. Las tareas adicionales siguen abiertas hasta completarlas.
3. El responsable y administración pueden modificar, transferir o completar su tarea. Cualquier usuario interno puede tomar una tarea huérfana o asignarla a alguien activo. Reasignar exige un motivo y conserva el plazo. El cambio queda en la bitácora y no cambia el técnico de V1.
4. El motor usa horas corridas de Bogotá. A dos horas del vencimiento se marca la proximidad. Se escala una tarea con 24 h de retraso o al vencer bloqueada o sin responsable activo. A las 48 h sin actividad se escala la acción principal. Intervienen la fecha de entrada, la etapa, el contacto registrado, la respuesta del cliente, el control aprobado y las tareas completadas. La verificación de inventario y la reasignación no reinician el reloj.
5. Las señales se calculan al consultar el panel, con refresco cada 30 segundos en la pestaña activa. Se ordenan primero las escaladas, seguidas por las vencidas, las próximas o bloqueadas o sin responsable, las de hoy o prioridad alta y las restantes. A igual nivel manda el plazo. No se envían mensajes ni se cambia de responsable automáticamente.
6. Ante un corte de conexión conserva la ventana abierta. Revisa el estado antes de reintentar. Los borradores de Operación viven en memoria y se pierden al recargar. La aplicación advierte al cerrar con cambios pendientes.

### Verificación de la versión

Los campos nuevos viven en el JSON existente. El motor proyecta alertas sin migrar las órdenes históricas ni crear filas al consultar. La prueba de navegador usa una base efímera, guarda una ubicación, asigna el compromiso y aprueba la propuesta en móvil. El flujo de integración crea una copia de esa base simulada, la restaura en otra y comprueba la ubicación y la aprobación. Esta prueba no certifica los respaldos de producción.
