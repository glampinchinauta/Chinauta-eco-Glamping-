# Ejemplo de plan de pruebas (ilustrativo)
Riesgo alto → doble reserva simultánea: prueba de integración con 2 solicitudes concurrentes; esperado: 1 éxito y 1 rechazo.
Riesgo alto → pago confirmado por webhook duplicado: esperado: una sola confirmación.
Riesgo medio → formulario móvil: Playwright en viewport 390×844 completa el flujo.
No probado: cobros con tarjeta real (fuera de alcance, solo modo de prueba).
