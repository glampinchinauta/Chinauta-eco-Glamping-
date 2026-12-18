# Sistema de enrutamiento de Skills

## Flujo
1. **Clasificar** la petición con `route.py` (o a mano con la tabla). Salida: capacidad(es), responsable, apoyo, disponibilidad y avisos de autorización.
2. **Comprobar disponibilidad**: un responsable `library-draft` o `on-disk-not-registered` puede no estar instalado en esta sesión; verificarlo antes de invocarlo (no asumir).
3. **Dividir** si hay varias capacidades: un responsable por subtarea.
4. **Delegar** con el contrato de `ARQUITECTURA-AGENTES.md`.
5. **Validar** el retorno (`VALIDACION-RESULTADOS.md`) y **registrar** (`REGISTRO-EJECUCION.md`).

## Estados de salida
| Estado | Significado | Acción |
|---|---|---|
| OK | Un responsable claro | Delegar |
| AMBIGUO | Empate entre responsables distintos | Precedencia o preguntar |
| SIN_RESPONSABLE | Capacidad sin dueño (UX, Google/TikTok Ads, agentes) | Informar; no improvisar |
| SIN_COINCIDENCIA | No encaja en ninguna capacidad | Tarea general o pedir aclaración |

## Precedencia (empates y solapes)
`proyecto (proj-*)` > `biblioteca universal` > `plugin` > `integrada`. En Chinauta, `cto-desarrollo-premium` (específica) y `cto-universal` (universal) pueden coincidir: aplican ambas y, si chocan, **gana la específica**.

## Reglas
- Una capacidad, un responsable (`routing-table.yaml`). Alta de capacidad nueva = una fila + verificación con `conflict_check.py`.
- El enrutamiento nunca cruza proyectos: el contexto de proyecto se fija al inicio (`--project`) y no cambia durante la ejecución.
- Una petición con intención de riesgo (`authorization_triggers`) se detiene hasta tener autorización (`PERMISOS.md`), aunque el responsable esté claro.
- Palabras clave nuevas se añaden a `triggers` con una prueba en `tests/run_tests.py`.
