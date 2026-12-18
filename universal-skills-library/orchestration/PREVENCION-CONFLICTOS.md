# Prevención de duplicaciones y conflictos

## Controles
| Riesgo | Control | Herramienta |
|---|---|---|
| Dos Skills con el mismo nombre | Se comprueba contra registro y disco antes de instalar | `conflict_check.py` (COLISIÓN = error) |
| Una capacidad con dos dueños | Tabla única; ids únicos | `conflict_check.py` |
| Responsable inexistente | Verifica que `library-draft` exista y que `registered` figure en el registro | `conflict_check.py` |
| Solape de funciones | Similitud (Jaccard) entre descripciones nuevas y existentes | `conflict_check.py --against … --threshold` |
| Activación cruzada | Precedencia proyecto > biblioteca > plugin > integrada | `ENRUTAMIENTO.md` |
| Dos agentes editando lo mismo | El orquestador serializa tareas con rutas comunes | `ARQUITECTURA-AGENTES.md` |
| Mezcla de proyectos | Un contexto por ejecución; registro por proyecto | `execlog.py`, `validate_result.py --project` |

## Proceso para añadir una Skill nueva
1. Buscar si ya existe un responsable (`route.py` con su descripción). Si existe, **mejorar/delegar**, no duplicar.
2. Añadir fila en `routing-table.yaml`.
3. `conflict_check.py` sin errores; revisar los avisos de solape.
4. Validación estática (`validation/validate_skills.py`) y casos en `tests/`.
5. Instalar en un proyecto piloto antes de uso global.

## Resultado actual (verificado en esta sesión)
4 Skills nuevas contra 135 existentes: 0 colisiones de nombre, 0 errores. Único solape relevante: `cto-universal` ↔ `cto-desarrollo-premium` (similitud 0,08) y `security-owasp-engineer` ↔ `cto-desarrollo-premium` (0,07). La segunda es específica de Chinauta; la regla «gana la específica» lo resuelve.
