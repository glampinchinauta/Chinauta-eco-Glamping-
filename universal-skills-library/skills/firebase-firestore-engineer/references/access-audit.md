# Auditoría de acceso
Preguntas a responder con evidencia:
1. ¿Quién puede leer cada colección? ¿escribir? ¿borrar? (tabla colección × rol × vía cliente/admin).
2. ¿Hay colecciones con datos personales o de pago legibles por usuarios que no son su dueño?
3. ¿Los registros críticos (reservas, pagos, cambios de rol) dejan rastro de **quién, qué y cuándo**? Si no, proponer colección `auditLog` escrita solo por backend.
4. ¿Hay cuentas administradoras sin MFA o claves de servicio en el repo?
5. ¿Los logs de Cloud Logging / auditoría de acceso a datos están habilitados donde el riesgo lo justifica? (Verificar costos y ajustes vigentes.)
Entrega: matriz de acceso + lista de brechas + plan priorizado.
No incluir valores de secretos ni datos personales reales en el informe; usar identificadores enmascarados.
