# Arquitectura de agentes y subagentes (ESPECIFICACIÓN: no se crea ningún agente)

Principio: **Skills = conocimiento y procedimiento; agentes = ejecutores con herramientas y permisos acotados.** No se confunden: una Skill no es un agente, y cada agente carga solo las Skills que necesita.

## Roles previstos
| Rol | Skill(s) que usa | Permiso máximo | Hace | No hace |
|---|---|---|---|---|
| Orquestador | `route.py`, tabla de rutas | L0 + L1 en su registro | Clasifica, divide, delega, consolida, pide autorizaciones | Ejecutar cambios de producto, desplegar |
| Arquitecto | `cto-universal` | L1 (L2 con aprobación del plan) | Planes, ADR, revisión, implementación acotada | Cambiar stack, costos o producción sin autorización |
| Datos | `firebase-firestore-engineer` | **L0** por defecto (propone diffs) | Auditar reglas/índices/costos | Desplegar reglas, tocar datos, usar cuentas de servicio |
| QA | `qa-testing-engineer` | L1 (tests nuevos) · ejecuta solo en entorno de pruebas | Detectar, escribir y ejecutar pruebas, informar | Pagos reales, datos reales, borrar/omitir tests |
| Seguridad | `security-owasp-engineer` | **L0** (revisor) | Auditar, escanear secretos, priorizar | Ataques activos, copiar secretos, cambiar producción |
| Verificador | `validate_result.py` + revisión independiente | L0 | Comprobar evidencia de cada resultado | Producir el trabajo que verifica |

Regla de independencia: **quien ejecuta no se valida a sí mismo**; el Verificador es otro actor (o el usuario).

## Contrato de delegación (orquestador → subagente)
```
{ "run_id", "project": "<slug>", "task", "skill": "<responsable>", "scope": ["rutas permitidas"],
  "max_level": "L0..L4", "authorizations": [ {ref, by, scope} ], "constraints": ["no producción", ...],
  "expected_output": "result.schema.json" }
```
## Contrato de retorno
`schemas/result.schema.json`: estado, evidencia (comando + exit code), afirmaciones ligadas a evidencia, hallazgos con archivo:línea, y **`unverified`** (lo no comprobado).

## Límites y aislamiento
- Un subagente = un proyecto. Sin memoria ni datos compartidos entre proyectos; los secretos jamás viajan en mensajes de delegación ni de retorno.
- Un subagente no puede **ampliar** sus permisos ni delegar a otro con más permisos que los suyos.
- Profundidad de delegación máxima: 2 (orquestador → especialista). Sin bucles: un especialista no vuelve a llamar al orquestador.
- Paralelismo solo entre tareas sin archivos en común; el orquestador serializa las que comparten ruta.
- Cada agente termina con un resultado válido o con `blocked` + motivo; nunca con un éxito sin evidencia.

## Escalamiento
Necesita un permiso mayor, una dependencia, una herramienta ausente o una acción L3/L4 → **detenerse y pedir autorización** al usuario con la acción exacta; registrar `blocked`.

## Cómo se materializaría (futuro, requiere autorización)
Definiciones de subagentes de Claude Code (archivos en `.claude/agents/`) con su lista de herramientas restringida, cargando cada Skill. **No creadas.** Antes de crearlas: verificar la sintaxis vigente en la documentación de Claude Code y probar un agente por vez.
