# Flujos de reservas: casos mínimos
1. **Disponibilidad**: fechas libres/ocupadas, mínimo de noches, bloqueos, capacidad (huéspedes).
2. **Doble reserva**: dos solicitudes simultáneas para la misma unidad y fecha → solo una gana (prueba de concurrencia en backend, no solo en UI).
3. **Fechas y zonas horarias**: cambio de mes/año, año bisiesto, horario de verano si aplica, «día» según la zona del negocio, check-in/out el mismo día.
4. **Precios**: temporadas, festivos, descuentos, impuestos, redondeo; el total lo calcula el **servidor**.
5. **Estados**: pendiente → confirmada → cancelada/completada; transiciones inválidas rechazadas.
6. **Cancelación y cambios**: políticas, reembolso parcial, liberación de disponibilidad.
7. **Confirmaciones**: correo/WhatsApp enviados una sola vez, con datos correctos (con el servicio simulado).
8. **Datos del cliente**: validación de teléfono, correo y documento; textos largos; caracteres especiales; privacidad (un cliente no ve reservas de otro).
9. **Panel administrativo**: crear/editar/bloquear; permisos de rol; auditoría de cambios.
10. **Móvil**: el flujo completo en pantalla pequeña, teclado, rotación.
