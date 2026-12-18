---
name: security-owasp-engineer
description: "Seguridad de aplicaciones web y APIs con enfoque OWASP Top 10: autenticación y autorización, gestión de secretos, seguridad de Firebase, dependencias vulnerables, auditoría de código y protección de datos. Usar al pedir auditoría de seguridad, revisar login, pagos, reglas, claves expuestas o antes de publicar."
license: Proprietary
metadata:
  version: "0.1.0"
  status: borrador-sin-probar-en-proyecto
---

# Security / OWASP engineer

Skill **universal** y defensiva. Solo se audita código y sistemas **propios o con autorización del dueño**.

## Reglas innegociables
1. **Nunca muestres, copies ni guardes un secreto** (claves, tokens, contraseñas, claves privadas, cadenas de conexión) en respuestas, informes, documentación, commits ni capturas. Reporta tipo + ubicación (`archivo:línea`) y recomienda **rotarlo**. Si lo ves por casualidad, no lo repitas.
2. No ejecutes ataques activos (escaneos de puertos, fuerza bruta, explotación) ni pruebas contra sistemas de terceros o producción sin autorización explícita y por escrito del dueño.
3. No cambies configuración de producción, reglas desplegadas ni credenciales sin autorización. Propón el cambio como diff.
4. Distingue **hallazgo confirmado** (lo viste en el código/configuración) de **sospecha** (requiere prueba) y de **no verificado**.
5. No inventes CVEs, versiones ni configuraciones de proveedores: consulta la documentación oficial vigente (la edición de OWASP Top 10 y los límites de los proveedores cambian).

## Paso 0: reconocer (solo lectura)
- `python3 -I scripts/scan-secrets.py <ruta>`: busca secretos en el árbol de trabajo y revisa higiene (`.gitignore`, archivos `.env` versionados). **Imprime ubicación y tipo, nunca el valor.**
- Mapea: puntos de entrada (rutas/endpoints), autenticación, autorización, almacenamiento de datos, integraciones (pagos, correo, WhatsApp), despliegue, y qué datos personales se manejan.
- Si hay Firebase, aplica también `references/firebase-security.md` y, si existe, delega el detalle en `firebase-firestore-engineer`.

## Flujo de auditoría
1. Reconocer (paso 0). 2. Modelo de amenazas breve: activos, actores, superficies. 3. Revisar por categoría (`references/owasp-top10-checklist.md`). 4. Dependencias (`references/dependencies.md`). 5. Secretos y configuración (`references/secrets-management.md`). 6. Datos personales (`references/data-protection.md`). 7. Informe priorizado.

## Qué cubrir
| Tema | Referencia |
|---|---|
| Lista de revisión OWASP Top 10 | `references/owasp-top10-checklist.md` |
| APIs: validación, límites, CORS, errores | `references/api-security.md` |
| Autenticación y autorización | `references/authn-authz.md` |
| Secretos | `references/secrets-management.md` |
| Firebase | `references/firebase-security.md` |
| Dependencias y cadena de suministro | `references/dependencies.md` |
| Protección de datos y privacidad | `references/data-protection.md` |

## Formato del hallazgo
`[CRÍTICO|ALTO|MEDIO|BAJO] categoría OWASP · ubicación · qué pasa · impacto realista · arreglo concreto (diff o pasos) · cómo verificar`. Cierra con **lo no verificado** y supuestos.

## Priorización
Crítico: explotable sin autenticación o expone datos/dinero/secretos. Alto: explotable con una cuenta normal. Medio: requiere condiciones. Bajo: endurecimiento.

## Entrega de arreglos
Propón el arreglo mínimo seguro; aplica cambios en el repo solo si se pidió. Tras corregir, **vuelve a ejecutar** el escáner y las pruebas y reporta el resultado real. Un secreto que estuvo en el historial de Git sigue comprometido aunque se borre: recomienda rotarlo.

## Delegación (verifica que existan antes de nombrarlas)
Pruebas de seguridad automatizadas → `qa-testing-engineer`. Reglas de Firestore → `firebase-firestore-engineer`. Cambios de arquitectura → `cto-universal`. Para revisar el diff pendiente existe la Skill integrada `security-review`; esta Skill cubre auditorías completas.
