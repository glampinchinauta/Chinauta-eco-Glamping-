# MAPA DE DEPENDENCIAS

Verificado en esta sesión (conexión real, no solo configuración).

## Servidores MCP
| Servidor | Estado en esta sesión | Skills afectadas |
|---|---|---|
| `felipe-mcp` (`run_playbook`, `list_skills`) | Herramientas visibles. **No probado** que el token `fv_` sea válido | 26 Skills `felipe-vergara-mcp:*` |
| `plugin:small-business:*` (hubspot, quickbooks, shopify, stripe, gusto, zapier, tiktok, xero, zoho, slack, notion, paypal, square, wix, trello, monday, myob, ramp, expensify, docusign, clay, apollo-io, atlassian, airwallex, emergent, mailchimp, ringex, canva…) | **Fallaron**: proxy 403 «no rule allows this host» | ~30 de las 44 Skills `small-business:*` |
| `plugin:small-business:gmail`, `google-calendar` | Conectados | `inbox-manager`, `call-list`, `speed-to-lead` (parcial) |
| `Canva`, `Stripe` (cuenta) | Requieren autorización | `canva-creator`, `social-content-engine` |
| `Firecrawl` | Conectado | 21 Skills servidas por Firecrawl; `graphix-glow-prospeccion` podría apoyarse en `local-businesses` (no verificado) |
| `Bird` | Conectado | `bird-cli`, `email-audit`; WhatsApp/SMS/email |
| `META_ADS_MCP` | Conectado | Datos reales de Meta para Skills Felipe de auditoría |
| `Google_Analytics`, `Tag_manager`, `Vercel`, `Google_Drive`, `Gamma`, `Claude_Docs` | Conectados | No hay Skill propia que los orqueste |
| `playwright` (plugin felipe) | Conectado | Candidato de apoyo para `qa-testing-engineer` |

## Dependencias entre Skills
- `small-business:monday-brief` → `business-pulse` + `report-builder`.
- `small-business:close-month` → `month-end-prep` → `cash-flow-snapshot`.
- `small-business:plan-payroll` → `cash-flow-snapshot` + `invoice-chase` + `payroll-prep`.
- `small-business:pay-the-bills` → `ap-processor` + `cash-flow-snapshot`.
- `small-business:tax-prep` → `month-end-prep` + `tax-season-organizer`.
- `felipe-vergara-mcp:*` → `configurar-token` cuando hay 401.
- Skills nuevas: ver `skills/*/SKILL.md` (sección «Dependencias»). Ninguna depende de otra Skill ni de un MCP para funcionar; usan herramientas estándar (Read, Grep, Bash).

## Dependencias de herramientas locales
| Herramienta | Verificada | Usada por |
|---|---|---|
| Node/npm, `tsx` | `package.json` del repo la declara; no instalada aquí | `qa-testing-engineer` (detecta, no instala) |
| Playwright | Preinstalado en el contenedor (según entorno) | `qa-testing-engineer` |
| Firebase CLI / emulador | **No verificado** | `firebase-firestore-engineer` (lo marca como opcional) |
| `npm audit`, `osv-scanner`, `gitleaks` | **No verificados** | `security-owasp-engineer` (detecta y degrada con elegancia) |
