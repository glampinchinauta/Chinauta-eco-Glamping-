# Checklist de revisión de código
**Corrección**: ¿hace lo que dice? casos límite (vacío, nulo, zona horaria, concurrencia, duplicados), idempotencia.
**Seguridad**: validación de entrada, autorización en servidor, secretos fuera del código, consultas parametrizadas, salida escapada. Detalle: `security-owasp-engineer`.
**Errores**: se capturan donde se puede actuar; mensajes útiles sin filtrar datos internos; no se tragan excepciones.
**Pruebas**: cambia el comportamiento → hay prueba; las pruebas fallan si el código está mal.
**Diseño**: responsabilidades claras, sin duplicación innecesaria, nombres honestos, sin abstracciones prematuras.
**Rendimiento**: consultas N+1, bucles costosos, bundle, imágenes, llamadas redundantes.
**Mantenimiento**: legible, documentado donde no es obvio, sin código muerto ni TODO sin dueño.
**Formato del hallazgo**: `archivo:línea · severidad (crítica/alta/media/baja) · problema · arreglo sugerido`.
