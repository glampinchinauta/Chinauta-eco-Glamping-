# Flujos de pago: casos mínimos (solo modo de prueba)
Antes de empezar: confirma que las credenciales cargadas son de **prueba**. Si hay duda, detén las pruebas y pregunta.
1. Pago exitoso → reserva confirmada **solo** tras confirmación del servidor/webhook, no por el redirect del navegador.
2. Tarjeta rechazada, fondos insuficientes, error de red, abandono del pago → la reserva no queda confirmada y el cliente ve un mensaje claro.
3. Autenticación adicional (3DS/OTP) si el proveedor la usa.
4. **Webhooks**: firma válida/ inválida, evento duplicado (idempotencia), llegada fuera de orden, reintento.
5. Montos: el servidor recalcula; manipular el precio en el cliente debe fallar.
6. Reembolsos totales y parciales; estados resultantes.
7. Doble clic en «Pagar» → un solo cobro.
8. Expiración de reservas con pago pendiente (liberación de disponibilidad).
9. Registros: no se almacenan datos de tarjeta; los logs no contienen datos sensibles.
Usa los datos de prueba oficiales del proveedor (consulta su documentación vigente; no inventes números de tarjeta).
