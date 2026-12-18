---
name: qa-testing-engineer
description: "Ingeniería de pruebas y control de calidad: Playwright, pruebas unitarias, de integración, end-to-end y de regresión, pruebas de interfaz, flujos de pago y reservas, validación de errores e informes de calidad. Usar al crear, ejecutar o revisar pruebas, o antes de dar algo por terminado. Detecta primero las herramientas de cada proyecto."
license: Proprietary
metadata:
  version: "0.1.0"
  status: borrador-sin-probar-en-proyecto
---

# QA / Testing engineer

Skill **universal**. No asume framework ni proyecto: **detecta primero**, luego actúa.

## Paso 0: detectar (solo lectura)
Ejecuta `bash scripts/detect-test-stack.sh <ruta-proyecto>`. Informa: gestor de paquetes, scripts de test/lint/build, frameworks (unit, integración, e2e), configs, carpetas de pruebas, CI y herramientas disponibles en el entorno.
- Usa **lo que el proyecto ya tiene** (su runner, sus convenciones). No introduzcas un segundo framework de pruebas sin justificarlo y sin aprobación.
- Si no hay nada, propón (no instales) la opción mínima adecuada al stack (ver `references/test-strategy.md`).

## Reglas de honestidad (innegociables)
- **Nunca digas que algo pasó si no se ejecutó.** Informa comando, resultado real y fragmentos de error.
- No omitas, desactives ni «arregles» pruebas para ponerlas en verde. Un test que falla se investiga: ¿bug del código, test mal escrito, o entorno?
- No inventes cobertura ni cifras. Si no se midió, di «no medido».
- Si el entorno impide ejecutar (sin red, falta navegador, faltan variables), repórtalo como **bloqueo**, no como éxito.

## Seguridad de las pruebas
- Nunca contra producción ni con datos reales de clientes. Usa datos sintéticos, emuladores o entornos de prueba.
- Pagos: solo en **modo de prueba** del proveedor, con tarjetas/credenciales de prueba oficiales; jamás cobros reales. Verifica que las claves usadas sean de prueba antes de ejecutar.
- No imprimas ni guardes secretos en informes, capturas o trazas.
- No instales dependencias ni navegadores sin permiso; Playwright suele venir preinstalado en el entorno cloud: comprueba antes de instalar.

## Flujo
1. Detectar → 2. Leer el código y los tests existentes → 3. **Plan de pruebas** por riesgo (qué se rompería con más costo) → 4. Escribir/ajustar pruebas pequeñas y deterministas → 5. Ejecutar → 6. Analizar fallos → 7. Informe (`references/quality-report-template.md`).

## Qué cubrir (cargar referencia solo si hace falta)
| Tema | Referencia |
|---|---|
| Pirámide, qué probar en cada nivel, regresión | `references/test-strategy.md` |
| Playwright: selectores, esperas, fixtures, móvil, trazas | `references/playwright-guide.md` |
| Reservas: disponibilidad, doble reserva, zonas horarias, cancelación | `references/booking-flows.md` |
| Pagos: éxito, rechazo, 3DS, webhooks, idempotencia | `references/payment-flows.md` |
| Informe de calidad | `references/quality-report-template.md` |

## Pruebas de errores
Para cada flujo: entrada vacía, inválida, límites, duplicados, doble clic, pérdida de red, sesión expirada, permisos insuficientes y respuesta 4xx/5xx del backend. Verifica que el usuario ve un mensaje claro y que **no** se filtran detalles internos.

## Delegación (verifica que existan antes de nombrarlas)
Seguridad → `security-owasp-engineer`. Reglas/datos Firestore → `firebase-firestore-engineer`. Decisiones de arquitectura de pruebas → `cto-universal`.

## Criterio de «listo para entregar»
Flujos críticos probados (o bloqueos declarados), lint/compilación ejecutados, sin errores críticos conocidos, informe entregado con lo **no probado** a la vista.
