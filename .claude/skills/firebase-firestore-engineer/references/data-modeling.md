# Modelado en Firestore
- Modela por **consultas**, no por entidades: primero lista las pantallas/flujos y qué lee cada una.
- Documento ≤ 1 MiB; evita arrays que crecen sin límite → usa subcolección o documentos separados.
- Subcolecciones: útiles para pertenencia fuerte (reserva → pagos); las consultas por grupo usan `collectionGroup` y requieren índice.
- Desnormaliza lo que se lee junto (p. ej. nombre del cliente en la reserva) y define quién mantiene la copia (Function o transacción).
- IDs: evita IDs secuenciales o monotónicos en rutas de alta escritura (hotspots); usa IDs automáticos o con prefijo aleatorio. No uses datos personales como ID.
- Fechas: guarda `Timestamp` en UTC; guarda además la zona horaria del negocio si importa para «día de la reserva».
- Concurrencia (doble reserva): usa **transacciones** o escrituras condicionales; nunca «leer, decidir en el cliente, escribir».
- Contadores: `increment()` o contadores fragmentados si la tasa es alta (≈1 escritura/s por documento como referencia orientativa; verificar los límites vigentes en la documentación oficial).
- Estados: usa campos de estado con transiciones válidas, validadas en reglas o servidor.
