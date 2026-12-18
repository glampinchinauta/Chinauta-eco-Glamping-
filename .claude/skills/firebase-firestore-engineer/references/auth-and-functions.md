# Autenticación, roles y Cloud Functions
## Auth
- Proveedores mínimos necesarios; exigir verificación de correo cuando importe; limitar registros abusivos (verificar App Check y límites vigentes).
- Roles con **custom claims** asignadas solo desde backend (Admin SDK) y verificadas en reglas/servidor; recordar que un cambio de claim se refleja al renovar el token.
- Administradores: lista pequeña, MFA, y sin claves compartidas.
## Cloud Functions
- Validar entrada y **autorización dentro de la función** (los callable traen `auth`; las HTTP no verifican nada por sí mismas).
- Idempotencia en webhooks (guardar el ID del evento procesado) y verificación de firma.
- Secretos en el gestor de secretos del proveedor (`defineSecret`/Secret Manager), nunca en el código ni en variables versionadas.
- Evitar funciones que se disparan a sí mismas; fijar `maxInstances`; manejar reintentos.
- Región cercana a los datos; vigilar arranques en frío en rutas críticas.
- Confirma versiones y sintaxis del SDK en la documentación oficial vigente antes de escribir código.
