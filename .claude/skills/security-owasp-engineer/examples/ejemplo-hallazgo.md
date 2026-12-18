# Ejemplo (ilustrativo)
[ALTO] A01 Control de acceso roto · api/reservas.ts:88 · GET /reservas/:id no comprueba que la reserva pertenezca al usuario · cualquier usuario autenticado puede leer reservas ajenas cambiando el ID · añadir comprobación de propiedad o rol admin en el servidor · verificar con dos cuentas (A no puede leer la reserva de B).
Secreto: [CRÍTICO] clave de tipo «Stripe LIVE» en config.js:12 · rotar de inmediato; no se reproduce su valor aquí.
No verificado: historial de Git, configuración del proveedor de hosting.
