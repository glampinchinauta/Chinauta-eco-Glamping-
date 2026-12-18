# Capa de orquestación (Fase C)

**Estado: diseño + herramientas deterministas. NO hay agentes autónomos creados.** Nada aquí ejecuta Skills ni agentes por sí solo.

| Pieza | Archivo | Implementado como |
|---|---|---|
| Enrutamiento | `ENRUTAMIENTO.md`, `routing-table.yaml` | tabla + `scripts/route.py` (sin IA, sin red) |
| Agentes y subagentes | `ARQUITECTURA-AGENTES.md` | **solo especificación** (contratos y límites) |
| Permisos y autorizaciones | `PERMISOS.md` | niveles L0-L4 + detección de intención de riesgo en `route.py` |
| Registro y auditoría | `REGISTRO-EJECUCION.md`, `schemas/exec-log.schema.json` | `scripts/execlog.py` (JSONL con cadena de hashes) |
| Conflictos y duplicaciones | `PREVENCION-CONFLICTOS.md` | `scripts/conflict_check.py` |
| Validación de resultados | `VALIDACION-RESULTADOS.md`, `schemas/result.schema.json` | `scripts/validate_result.py` |

Pruebas: `python3 -I tests/run_tests.py` (44 casos, usa directorios temporales, no toca proyectos).

## Límites honestos
- El enrutador es por palabras clave: no entiende intención. Sirve de red de seguridad y de documentación ejecutable; la decisión final es del modelo y del usuario.
- Los permisos aquí definidos son **política y registro**. La aplicación real de permisos la hace el modo de permisos de Claude Code y las listas `allowed-tools`/reglas de la configuración (verificar en la documentación vigente); esta capa no puede impedir por sí sola que una herramienta se ejecute.
- El registro de ejecución es tan completo como lo que se registre en él: no intercepta herramientas automáticamente.
