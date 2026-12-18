# Checklist OWASP Top 10
Numeración de la edición 2021. **Verifica en owasp.org la edición vigente** (versiones más recientes reorganizan categorías, p. ej. cadena de suministro y manejo de condiciones excepcionales); conserva las preguntas, ajusta los números.
| Cat. | Pregunta clave |
|---|---|
| A01 Control de acceso roto | ¿Cada endpoint comprueba identidad **y** propiedad/rol en el servidor? ¿IDs de otros usuarios (IDOR)? ¿CORS y rutas admin protegidas? |
| A02 Fallas criptográficas | ¿TLS en todo? ¿Contraseñas con hash adaptativo (argon2/bcrypt/scrypt)? ¿Datos sensibles cifrados donde corresponde? ¿Claves fuera del código? |
| A03 Inyección | ¿Consultas parametrizadas? ¿Salida escapada (XSS)? ¿Sin `eval`/`innerHTML` con datos del usuario? ¿Comandos de sistema sin entrada libre? |
| A04 Diseño inseguro | ¿Hay límites de tasa, validación de reglas de negocio (precios, estados) en servidor, flujos de pago a prueba de manipulación? |
| A05 Configuración incorrecta | ¿Cabeceras de seguridad, modo debug apagado, errores sin trazas, permisos mínimos, buckets/reglas no abiertos? |
| A06 Componentes vulnerables | ¿Dependencias auditadas y con lockfile? ¿Versiones sin soporte? |
| A07 Fallas de autenticación | ¿Fuerza bruta limitada? ¿Sesiones/tokens con expiración y revocación? ¿Recuperación de contraseña segura? ¿MFA en administradores? |
| A08 Integridad de software y datos | ¿Webhooks con firma verificada? ¿CI/CD protegido? ¿Dependencias de fuentes confiables? |
| A09 Registro y monitoreo | ¿Se registran inicios de sesión, cambios de permisos y pagos, sin datos sensibles? ¿Alertas? |
| A10 SSRF | ¿El servidor solicita URLs enviadas por el usuario? ¿Lista de destinos permitidos? |
