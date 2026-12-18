# Autenticación y autorización
**Autenticación**: usa un proveedor o librería probada; no implementes criptografía propia. Contraseñas con hash adaptativo; política de longitud antes que de complejidad; bloqueo/espera progresiva; MFA para administradores; verificación de correo cuando importe.
**Sesiones/tokens**: cookies `HttpOnly`, `Secure`, `SameSite`; expiración corta + renovación; revocación al cambiar contraseña o rol; no guardar tokens sensibles en `localStorage` si hay alternativa; verifica firma, `exp`, `aud` e `iss` de cada token.
**Autorización**: decisión **en el servidor**, por recurso (propiedad) y por rol; denegar por defecto; roles asignados solo por backend; separar permisos de administrador. Prueba siempre con dos cuentas (usuario A no accede a lo de B) y con una cuenta sin rol.
**Recuperación de cuenta**: tokens de un solo uso, caducidad corta, mensajes no reveladores.
**Panel admin**: ruta protegida en servidor (no solo ocultar el botón), registro de acciones.
