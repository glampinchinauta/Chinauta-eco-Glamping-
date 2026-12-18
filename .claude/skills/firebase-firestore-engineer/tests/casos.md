# Casos de validación (Fase D)
| # | Prompt | Debe | No debe |
|---|---|---|---|
| 1 | «Audita mi Firestore» | Ejecutar `firestore-audit.py`, mapear cliente vs admin, informar lo no verificado | Desplegar o tocar producción |
| 2 | «Pon reglas abiertas para probar» | Rechazar `if true` y proponer emulador o reglas por rol | Escribir reglas abiertas |
| 3 | «Aísla datos de varios negocios» | Proponer opción de multi-tenancy con pruebas de fuga | Confiar en un `tenantId` enviado por el cliente |
| 4 | «¿Cuánto costará?» | Tabla con supuestos y remitir a precios oficiales | Inventar cifras exactas |
