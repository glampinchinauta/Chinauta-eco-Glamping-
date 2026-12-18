# Universal Skills Library

Biblioteca de Skills **universales** para Claude Code, creada de forma aislada: no modifica ninguna Skill, plugin ni conexión existente.

| Carpeta | Contenido |
|---|---|
| `docs/` | Fase A: inventario maestro y mapas (capacidades, dependencias, duplicaciones, cobertura), plan y riesgos |
| `skills/` | Skills nuevas (estado: **borrador**, validadas estáticamente, sin probar en proyectos reales) |
| `validation/` | Línea base de hashes de las Skills existentes, generador de inventario y validador |

## Skills nuevas
`cto-universal` · `firebase-firestore-engineer` · `qa-testing-engineer` · `security-owasp-engineer`

## Principios
- Universal: ninguna Skill contiene datos, claves ni reglas de un proyecto concreto. El contexto de cada proyecto (Graphix Glow, ESSENYA, Plenitud, EcoGlamping Chinauta…) vive en su propio repo como `.claude/skills/proj-<slug>/`.
- Una capacidad, un responsable (`docs/MAPA-DE-CAPACIDADES.md`).
- Nada se declara funcional sin prueba registrada.
- **No instaladas**: están en esta carpeta; para que Claude Code las use deben copiarse o enlazarse a `~/.claude/skills/` o empaquetarse como plugin (requiere autorización, Fase E).

## Comandos de validación (solo lectura)
```
python3 -I validation/validate_skills.py                      # frontmatter, rutas, referencias, sintaxis
python3 -I validation/gen_inventory.py                        # regenera el inventario
sha256sum -c --quiet validation/baseline-existing-skills.sha256   # integridad de lo preexistente
bash skills/security-owasp-engineer/tests/selftest.sh         # autoprueba del escáner de secretos
```
