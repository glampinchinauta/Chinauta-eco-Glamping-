# Ejemplo de informe (ilustrativo)
[ALTO] firestore.rules:42 · `allow read: if request.auth != null` en `reservas` · cualquier usuario autenticado lee reservas ajenas · restringir a `resource.data.ownerUid == request.auth.uid` o rol `admin` · verificar con prueba en emulador (usuario B no puede leer reserva de A).
No verificado: costos reales (no hay acceso a facturación).
