# Taller V2 · Nanotronics

La rama `feature/nano-v2` se publica como un solo servicio desde el Dockerfile de la raíz. El frontend se sirve desde el mismo dominio que la API. El código anterior sigue desplegado por separado desde main.

## Operación

- Usa la cuenta habitual. La V2 consulta y modifica las órdenes reales de la V1. Cambios desde V1 se vuelven a consultar cada minuto con la pestaña activa. La V1 puede requerir recarga para ver movimientos de V2.
- El tablero inicial muestra órdenes abiertas y entregas de los últimos 14 días. Usa **Historial completo** o busca al cliente para incluir entregas anteriores. **Cargar más** amplía la consulta actual.
- En una reparación entra a **Taller**. Registra marca, modelo y serie. Guarda el expediente para consultar otras visitas con esa serie. El historial por teléfono compara el valor registrado y puede agrupar a personas que comparten número. Cada lista muestra hasta 30 visitas.
- Escribe la propuesta que leerá el cliente, el valor total y los días de garantía. Guarda la ficha. **Generar enlace privado** reemplaza el enlace anterior. Comparte el enlace por WhatsApp solo después de comprobar el número y el texto. No se envía nada automáticamente.
- Quien tenga el enlace puede consultar el estado y responder una vez a la propuesta pendiente. El enlace dura siete días. Cambiar equipo, precio, garantía o propuesta reinicia la decisión y anula el enlace. Revocar el enlace detiene el acceso, conservando la decisión registrada. La respuesta acredita uso del enlace, no identidad ni firma digital.
- Registra repuestos por cantidad y costo unitario en pesos. La contribución descuenta repuestos y mano de obra del valor final o, si falta, de la propuesta. No descuenta impuestos ni costos indirectos. La referencia de Alegra es texto libre. No hay emisión ni sincronización de facturas.
- Al entregar, registra pruebas y conformidad. Imprime un acta desde la pestaña Taller. Para un reingreso, crea una nueva orden y anota como origen el número de la anterior.
- La consulta opcional a Gemini incluye marca, modelo, síntoma actual y los últimos cinco problemas del mismo serial. Revisa el texto antes de confirmar. La respuesta requiere validación técnica.

## Despliegue y reversión

Railway debe resolver `DATABASE_URL` desde el backend original. Reutiliza su secreto de sesión y configuración de almacenamiento mediante referencias, sin copiar valores al repositorio. En producción la aplicación requiere PostgreSQL y comprueba que exista `repair_cards`. El arranque crea únicamente `nano_v2_workshop` cuando falta. No ejecuta Alembic ni ajusta secuencias en producción.

El endpoint `/health/ready` informa disponibilidad de base y almacenamiento. Antes de revertir, conserva un respaldo. Para volver al flujo anterior, usa la URL original y detén solo el servicio V2. No elimines la tabla nueva. Las órdenes ya modificadas siguen en la base común. Al detener V2 dejan de funcionar sus enlaces.

## Pruebas

GitHub Actions ejecuta Ruff, MyPy, pytest en SQLite, una selección en PostgreSQL temporal y el flujo de taller con Chromium de escritorio y vista móvil. Las pruebas recrean tablas exclusivamente en bases efímeras. No utilices datos de producción en CI.

## Lectura de indicadores

El resumen deduplica órdenes por período. Las intervenciones se atribuyen a quien ejecutó el movimiento. La columna de equipos a cargo usa el responsable guardado en la última transición a listo para entrega de cada orden dentro de la selección. El filtro de técnico limita primero los eventos por actor. Las órdenes antiguas sin captura de responsable se muestran como falta de información. El importe de cierre usa el último evento de entrega del período y solo suma valores capturados en el evento. No equivale a recaudo bancario.
