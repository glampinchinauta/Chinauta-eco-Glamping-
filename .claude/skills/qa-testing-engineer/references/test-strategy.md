# Estrategia de pruebas
**Pirámide**: muchas unitarias (rápidas, lógica pura) · algunas de integración (API + base de datos de prueba/emulador) · pocas e2e (flujos críticos de punta a punta).
**Prioriza por riesgo**: dinero (pagos), datos de clientes, reservas, autenticación, permisos, cálculos de precio/fechas.
**Regresión**: cada bug corregido añade una prueba que lo reproduce primero (rojo → verde).
**Deterministas**: sin dependencia de hora real, orden o red externa; fija fechas, semillas y datos.
**Dobles de prueba**: simula servicios externos (pasarelas, correo, WhatsApp); verifica contratos con una prueba en el entorno de pruebas del proveedor cuando exista.
**Opciones mínimas si no hay nada** (proponer, no instalar): TypeScript/JS → el runner nativo de Node o Vitest; Python → pytest; e2e web → Playwright.
**Métricas**: informa lo medido (nº de pruebas, pasan/fallan/omitidas, tiempo). Cobertura solo si se midió con herramienta.
