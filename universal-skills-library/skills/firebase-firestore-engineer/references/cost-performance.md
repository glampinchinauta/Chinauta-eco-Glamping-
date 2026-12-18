# Rendimiento y costos
Costo = lecturas + escrituras + eliminaciones + almacenamiento + red (+ funciones).
- Cuenta **lecturas por flujo**: una pantalla que lee 200 documentos cuesta 200 lecturas cada vez.
- Reduce: `limit`, paginación, caché del SDK, listeners acotados, desnormalización, agregaciones (`count()`, `sum()`) en lugar de leer todo.
- Listeners en tiempo real: solo donde aportan valor; desuscribir al salir de la pantalla.
- Evita bucles de escritura (función que escribe el documento que la dispara).
- Tareas masivas: lotes (`BulkWriter`) con control de tasa.
- TTL para datos temporales si aplica.
- Precios y cuotas cambian: **consulta la página oficial de precios** al estimar; presenta rangos y supuestos, no cifras exactas inventadas.
- Entregable: tabla «flujo → lecturas/escrituras estimadas por ejecución → ejecuciones/mes → costo estimado (con supuestos)».
