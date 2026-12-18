# Seguridad de APIs
- Autenticación en **cada** ruta no pública; autorización por objeto (propiedad) y por función (rol).
- Validación de entrada con esquema (tipos, longitudes, rangos, listas permitidas); rechaza campos desconocidos; no confíes en precios, totales ni estados enviados por el cliente.
- Límite de tasa y de tamaño de cuerpo; protección contra enumeración (respuestas uniformes en login/recuperación).
- CORS con orígenes explícitos, nunca `*` con credenciales.
- Errores genéricos al cliente; detalle solo en logs internos sin datos sensibles.
- Cabeceras: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` (ajusta a la app).
- Webhooks: verifica firma e idempotencia; responde rápido.
- Subida de archivos: tipo/tamaño permitidos, nombre regenerado, fuera de la raíz pública.
- Documentación y rutas de depuración/administración no expuestas en producción.
