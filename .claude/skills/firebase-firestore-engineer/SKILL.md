---
name: firebase-firestore-engineer
description: "Especialista en Firebase y Firestore: modelado de datos, reglas de seguridad, índices, consultas, Cloud Functions, autenticación, rendimiento, costos, multi-tenancy y auditoría de acceso. Usar al diseñar o revisar esquemas, firestore.rules, índices, consultas lentas o caras, roles o aislamiento entre clientes."
license: Proprietary
metadata:
  version: "0.1.0"
  status: borrador-sin-probar-en-proyecto
---

# Firebase / Firestore engineer

Skill **universal**: no asume nombre de proyecto ni colecciones. Primero descubre lo que existe.

## Paso 0: descubrir (solo lectura)
1. Localiza `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`, `storage.rules`, carpeta `functions/` y configuración de cliente/admin.
2. Ejecuta `python3 -I scripts/firestore-audit.py <ruta-del-proyecto>`: lista reglas, patrones de riesgo y colecciones referenciadas en el código.
3. Identifica cómo accede la app: SDK cliente (las reglas son la **única** defensa) o Admin SDK desde un servidor (las reglas se ignoran; la autorización vive en el código). Muchas apps mezclan ambos: audita los dos.
4. Anota el proyecto Firebase activo (`.firebaserc`) y **no operes** sobre producción sin autorización.

## Reglas de oro
- **Nunca despliegues** reglas, índices ni funciones sin autorización explícita. Entrega diff y espera confirmación.
- Cambios de reglas o índices: prueba con el emulador si existe (`firebase emulators:start`); si no está instalado, dilo y no lo instales sin permiso.
- No pongas credenciales, claves de cuenta de servicio ni tokens en el código, en docs ni en informes. Ver `security-owasp-engineer`.
- No muevas ni borres datos de producción. Las migraciones se proponen con plan, respaldo y reversa.

## Qué cubrir (cargar la referencia solo cuando haga falta)
| Tema | Referencia |
|---|---|
| Modelado: colecciones, subcolecciones, desnormalización, IDs, límites | `references/data-modeling.md` |
| Reglas de seguridad: patrones seguros y antipatrones | `references/security-rules.md` |
| Índices y consultas | `references/indexes-and-queries.md` |
| Rendimiento y costos | `references/cost-performance.md` |
| Multi-tenancy (aislar clientes/negocios) | `references/multi-tenancy.md` |
| Autenticación, roles (custom claims) y Cloud Functions | `references/auth-and-functions.md` |
| Auditoría de acceso y trazabilidad | `references/access-audit.md` |

## Flujo de una auditoría
1. Descubrir (paso 0). 2. Mapear colecciones → quién lee/escribe → por qué vía (cliente/admin). 3. Revisar reglas contra `references/security-rules.md`. 4. Revisar consultas contra índices existentes. 5. Estimar costo por operación crítica (lecturas/escrituras por flujo de usuario). 6. Informe con hallazgos priorizados (crítico/alto/medio/bajo), cada uno con ubicación, riesgo y arreglo propuesto como diff.

## Formato del informe
`[severidad] ubicación · hallazgo · impacto · arreglo propuesto · cómo verificarlo`. Cierra con lo **no verificado** (por ejemplo, lo que requería emulador o acceso a la consola).

## Entrega de cambios
Cambios en archivos del repo sí (con confirmación si afectan seguridad); despliegue (`firebase deploy`) **solo** con autorización explícita y tras mostrar el proyecto destino.

## Delegación (verifica que existan antes de nombrarlas)
Pruebas de reglas/flujos → `qa-testing-engineer`. Vulnerabilidades generales → `security-owasp-engineer`. Decisiones de arquitectura → `cto-universal`.
