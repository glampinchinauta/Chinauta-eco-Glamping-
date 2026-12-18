# MAPA DE CAPACIDADES

Una capacidad = un responsable funcional principal. Las demás Skills **delegan** o aportan datos, no compiten.
Estado: ✅ responsable verificado en disco y registrado · 🆕 nueva (borrador, sin probar en uso real) · ⚠️ parcial · ❌ sin responsable.

| # | Capacidad | Responsable principal | Apoyo / delega a | Estado |
|---|---|---|---|---|
| 1 | Arquitectura y programación | `cto-universal` 🆕 | `code-review`, `simplify` (integradas) | 🆕 |
| 2 | Desarrollo web y apps | `cto-universal` 🆕 | `web-artifacts-builder`, `frontend-design` (en disco, no registradas) | ⚠️ |
| 3 | Diseño UI/UX | — | `frontend-design` (no registrada), `dataviz` (solo gráficos) | ❌ |
| 4 | Branding y diseño gráfico | `small-business:brand-style` (look de salida) | `escanear-marca` (ADN para ads), `firecrawl:brand-identity` (extraer marca ajena), `canva-creator` (Canva sin autorizar) | ⚠️ |
| 5 | Marketing digital | `small-business:social-content-engine` | `content-strategy`, `growth-pulse` | ⚠️ (conectores caídos) |
| 6 | SEO | `small-business:seo-ai-visibility` | `firecrawl:seo-audit` (datos de página) | ✅ (SEO local: ❌) |
| 7 | Publicidad Meta | `felipe-vergara-mcp:analizar-campana` (diagnóstico) y `crear-campana` (creación) | resto de Skills Felipe como especialistas | ✅ si hay token |
| 7b | Publicidad Google / TikTok | — (`small-business:ad-manager` solo TikTok, conector caído) | | ❌ |
| 8 | Ventas y prospección | `graphix-glow-prospeccion` (México) · `small-business:lead-finder` (resto) | `outreach-composer`, `lead-triage`, `firecrawl:find-leads` | ✅ |
| 9 | Automatización con IA | `small-business:build-agent` | `build-connector` | ⚠️ |
| 10 | Agentes y subagentes | — | `skill-creator` solo crea Skills | ❌ (diseñado en Fase C, sin implementar) |
| 11 | MCP e integraciones | `mcp-builder` | — | ⚠️ en disco, no registrada |
| 12 | Bases de datos / Firebase | `firebase-firestore-engineer` 🆕 | | 🆕 |
| 13 | Seguridad y auditoría | `security-owasp-engineer` 🆕 | `security-review` (integrada, revisión de diff) | 🆕 |
| 14 | Testing y QA | `qa-testing-engineer` 🆕 | Playwright (herramienta, no Skill registrada) | 🆕 |
| 15 | Video UGC | — (`ai-video-pipeline` es video publicitario con IA, no UGC) | `video-making` (no registrada) | ❌ |
| 16 | Investigación y análisis | `deep-research` | `firecrawl`, `7-maletas`, `read-literature` | ✅ |
| 17 | Documentación y proyectos | `docs` / `docx` | `doc-coauthoring` (no registrada) | ⚠️ (gestión de proyecto: ❌) |

## Regla de desempate
1. Skill de proyecto (`proj-*`) > Skill universal de la biblioteca > Skill de plugin genérica.
2. Si dos Skills cubren lo mismo, gana la **responsable** de esta tabla; la otra se invoca solo si el usuario la nombra.
3. Una Skill nunca decide sobre datos de un proyecto distinto del activo.
