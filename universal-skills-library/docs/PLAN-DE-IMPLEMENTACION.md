# PLAN DE IMPLEMENTACIÓN

## Principios
1. Solo se crean archivos nuevos en `universal-skills-library/`. Nada existente se modifica, mueve ni elimina.
2. La biblioteca es **universal**: no contiene datos, claves ni reglas de un proyecto. El contexto de cada proyecto vive en su repo (`.claude/skills/proj-<slug>/`).
3. Una capacidad, un responsable (ver `MAPA-DE-CAPACIDADES.md`).
4. Ninguna Skill se declara «funcional» sin una prueba registrada. Estados: `borrador` → `validada-estática` → `probada-en-proyecto`.

## Fases
| Fase | Contenido | Estado | Requiere autorización |
|---|---|---|---|
| A | Inventario y 7 documentos | **Hecha** (esta entrega) | Concedida |
| B | 4 Skills nuevas (`cto-universal`, `firebase-firestore-engineer`, `qa-testing-engineer`, `security-owasp-engineer`) | **Hecha como borrador** | Concedida |
| B-val | Validación estática e integridad (hashes) | **Hecha** (ver informe) | — |
| C | Diseño de orquestación: enrutador, subagentes, permisos, registro de ejecución. **Solo diseño, sin agentes** | Pendiente | **Sí** |
| D | Validación ampliada: pruebas de activación (¿se disparan con las frases correctas?) y pruebas en cada proyecto real | Pendiente | **Sí** |
| E | Instalación para uso: copiar/enlazar `skills/*` a `~/.claude/skills` (o plugin propio) | Pendiente | **Sí**, es un cambio fuera de la carpeta nueva |

## Estructura por Skill
```
skills/<nombre>/
  SKILL.md            # < 500 líneas, instrucciones principales
  references/*.md     # detalle extenso, se carga bajo demanda
  scripts/            # solo automatización real y probada
  examples/           # ejemplos de uso
  tests/              # casos de validación (prompts esperados y criterios)
```

## Siguientes Skills candidatas (orden por prioridad, sin crear)
1. `ux-ui-designer` (hoy ❌). 2. `booking-payments-engineer` (reservas, pasarelas, WhatsApp; clave para ESSENYA, Plenitud y Chinauta). 3. `seo-local-tourism`. 4. `ads-google-tiktok`. 5. `ugc-video-producer`. 6. `agent-orchestrator` (tras Fase C). 7. `project-docs-manager`.

## Aislamiento entre proyectos (Graphix Glow, ESSENYA, Plenitud, EcoGlamping Chinauta)
- Cada repo: `.claude/skills/proj-<slug>/SKILL.md` con identidad, stack, reglas y aprobaciones propias.
- Credenciales: solo en variables de entorno o gestores de secretos de cada proyecto; las Skills nunca las copian.
- `cto-desarrollo-premium` (existente) se deja intacta; su sección «Aplicación a Eco Glamping Chinauta» es candidata a trasladarse a `proj-chinauta` **solo con autorización** y tras copia de seguridad.
