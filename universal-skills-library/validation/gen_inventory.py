#!/usr/bin/env python3
"""Genera docs/INVENTARIO-MAESTRO.md y la parte automática de MAPA-DE-DUPLICACIONES.md.
Solo LEE las Skills existentes. Solo ESCRIBE dentro de universal-skills-library/docs/.
Uso: python3 -I gen_inventory.py"""
import os, re, hashlib, yaml, collections
HERE = os.path.dirname(os.path.abspath(__file__))
LIB = os.path.dirname(HERE)
OUT = os.path.join(LIB, "docs")
SYN = "8b48049c-f6ec-45ef-9ac1-253fc20a17b4_33ed569f-85f9-4b9c-9e92-38f49f34bd55"
ROOTS = ["/root/.claude/skills", "/root/.claude/plugins", "/home/claude/.claude/skills",
         "/mnt/skills", "/opt/cu-desktop/skill"]
registry = set(open(os.path.join(HERE, "registry-snapshot.txt")).read().split())
PLUGIN_PREFIX = {"dab4db2f-d14c-4d0a-80d8-66f3f8b59717": "small-business",
                 "felipe-vergara-mcp": "felipe-vergara-mcp",
                 "cto-desarrollo-premium": "", "graphix-glow-prospeccion": ""}
PLUGIN_LABEL = {"dab4db2f-d14c-4d0a-80d8-66f3f8b59717": "plugin small-business",
                "felipe-vergara-mcp": "plugin felipe-vergara-mcp",
                "cto-desarrollo-premium": "plugin cto-desarrollo-premium",
                "graphix-glow-prospeccion": "plugin graphix-glow-prospeccion"}
# capacidad -> (descripcion, skill responsable)
CAP = {
 "ARQ": ("Arquitectura y programación", "cto-universal (NUEVA)"),
 "WEB": ("Desarrollo web y apps", "cto-universal (NUEVA)"),
 "UX": ("Diseño UI/UX", "SIN RESPONSABLE"),
 "BRAND": ("Branding y diseño gráfico", "small-business:brand-style"),
 "MKT": ("Marketing digital", "small-business:social-content-engine"),
 "SEO": ("SEO y posicionamiento", "small-business:seo-ai-visibility"),
 "ADS": ("Publicidad Meta/Google/TikTok", "felipe-vergara-mcp:analizar-campana (solo Meta)"),
 "SALES": ("Ventas y prospección", "small-business:lead-finder / graphix-glow-prospeccion (México)"),
 "AUTO": ("Automatización con IA", "small-business:build-agent"),
 "AGENT": ("Agentes autónomos y subagentes", "SIN RESPONSABLE"),
 "MCP": ("MCP e integraciones", "mcp-builder (en disco, NO registrada)"),
 "DB": ("Bases de datos y Firebase", "firebase-firestore-engineer (NUEVA)"),
 "SEC": ("Seguridad y auditoría", "security-owasp-engineer (NUEVA)"),
 "QA": ("Testing y control de calidad", "qa-testing-engineer (NUEVA)"),
 "VIDEO": ("Producción de video / UGC", "felipe-vergara-mcp:ai-video-pipeline (no UGC)"),
 "RES": ("Investigación y análisis", "deep-research"),
 "DOC": ("Documentación y gestión de proyectos", "docs / docx"),
 "FIN": ("Finanzas y contabilidad (fuera de las 17)", "small-business:* (conector caído)"),
 "OPS": ("Operación pyme / RRHH / soporte (fuera de las 17)", "small-business:*"),
 "ENV": ("Entorno Claude / utilidades de plataforma", "propia de cada Skill"),
 "PERS": ("Vida personal / otros (fuera de alcance)", "n/a"),
}
def cap_of(name):
    n = name.split(":")[-1]
    m = {
     "cto-desarrollo-premium":"ARQ","graphix-glow-prospeccion":"SALES","startup-hook-skill":"ENV",
     "frontend-design":"UX","web-artifacts-builder":"WEB","theme-factory":"UX","canvas-design":"BRAND",
     "brand-guidelines":"BRAND","brand-style":"BRAND","escanear-marca":"BRAND","canva-creator":"BRAND",
     "content-strategy":"MKT","social-content-engine":"MKT","growth-pulse":"MKT","marketing-monday":"MKT",
     "seo-ai-visibility":"SEO","lead-finder":"SALES","grow-pipeline":"SALES","outreach-composer":"SALES",
     "speed-to-lead":"SALES","lead-triage":"SALES","call-list":"SALES","reactivate":"SALES","crm-autopilot":"SALES",
     "proposal-builder":"SALES","build-agent":"AUTO","build-connector":"AUTO","mcp-builder":"MCP",
     "ai-video-pipeline":"VIDEO","video-making":"VIDEO","slack-gif-creator":"VIDEO","deep-research":"RES",
     "7-maletas":"RES","docs":"DOC","docx":"DOC","pdf":"DOC","pptx":"DOC","xlsx":"DOC","doc-coauthoring":"DOC",
     "internal-comms":"DOC","google-workspace":"DOC","file-reading":"DOC","pdf-reading":"DOC","report-builder":"DOC",
     "report-pack":"DOC","monday-brief":"DOC","business-pulse":"DOC","smb-router":"ENV","smb-onboard":"ENV",
     "skill-creator":"ENV","import-memory":"ENV","morning":"ENV","android-widget-builder":"ENV",
     "iphone-widget-builder":"ENV","artifact-emulator":"ENV","built-in-browser":"ENV","chrome-browser":"ENV",
     "computer-use":"ENV","computer-use-desktop":"ENV","product-self-knowledge":"ENV","learn":"RES",
     "setup-writing-style":"ENV","algorithmic-art":"BRAND","paint":"BRAND",
     "hiring-screener":"OPS","job-post-builder":"OPS","review-reputation":"OPS","ticket-deflector":"OPS",
     "inbox-manager":"OPS","contract-review":"OPS","grant-rfp-writer":"OPS","inventory-planner":"OPS","restock":"OPS",
     "ad-manager":"ADS","claude-science-migration":"ENV",
    }
    if n in m: return m[n]
    if n in ("ap-processor","cash-flow-snapshot","close-month","invoice-chase","month-end-prep","pay-the-bills",
             "payroll-prep","plan-payroll","tax-prep","tax-season-organizer","financial-calculator","file-expenses",
             "benepass-reimbursement"): return "FIN"
    if n in ("analizar-campana","metodologia-3qs","auditoria-completa-meta-ads","auditoria-de-anuncios-meta",
             "analisis-creativo-fv","calculadora-de-presupuestos","columnas-ads-manager","crear-campana",
             "deconstructor-de-imagenes","diversificacion-creativa","escalar-horizontal-vertical","espiar-competidores",
             "excel-de-estrategia","generador-de-nombres","monitor-pixel","niveles-de-consciencia","optimizacion-destino",
             "playbook-errores-meta","produccion-anuncios","simulador-resultados","sugeridor-productos-test",
             "analizador-ads-estaticos"): return "ADS"
    if n == "configurar-token": return "ENV"
    return "PERS"
DEPS = [("run_playbook","MCP felipe-mcp + token fv_"),("HubSpot","conector HubSpot"),("QuickBooks","conector QuickBooks"),
        ("Canva","conector Canva"),("Stripe","conector Stripe"),("Shopify","conector Shopify"),("Gusto","conector Gusto"),
        ("PayPal","conector PayPal"),("Square","conector Square"),("Xero","conector Xero"),("Gmail","conector Gmail"),
        ("Calendar","conector Google Calendar"),("Zapier","conector Zapier"),("TikTok","conector TikTok"),
        ("Google Places","herramienta Google Places (no verificada)"),("Playwright","Playwright"),
        ("chrome","extensión Chrome"),("Drive","Google Drive")]
def fm_of(path):
    t = open(path, errors="replace").read()
    m = re.match(r"---\n(.*?)\n---", t, re.S)
    try: fm = yaml.safe_load(m.group(1)) if m else {}
    except Exception as e: fm = {"_error": str(e)}
    return fm or {}, t
rows = []
for r in ROOTS:
    for d, dirs, fs in os.walk(r):
        if "SKILL.md" not in fs: continue
        p = os.path.join(d, "SKILL.md")
        fm, t = fm_of(p)
        folder = os.path.basename(d)
        name = str(fm.get("name", folder)).strip()
        desc = " ".join(str(fm.get("description", "")).split())
        h = hashlib.sha256(open(p, "rb").read()).hexdigest()
        scope, reg = "", name
        if "/plugins/synced/" in p:
            pid = p.split(SYN + "/")[1].split("/")[0]
            scope = PLUGIN_LABEL.get(pid, "plugin " + pid)
            pre = PLUGIN_PREFIX.get(pid, "")
            reg = f"{pre}:{name}" if pre else name
            kind = "Plugin"
        elif "/skills/synced/" in p:
            scope, kind = "sincronizada (cuenta claude.ai)", "Global/cuenta"
        elif p.startswith("/root/.claude/skills/") or p.startswith("/home/claude/.claude/skills/"):
            scope, kind = "personal/local (~/.claude/skills)", "Local"
        elif p.startswith("/mnt/skills/"):
            scope, kind = "catálogo de imagen " + p.split("/")[3], "Catálogo en disco"
        else:
            scope, kind = "sistema (/opt)", "Sistema"
        deps = sorted({lbl for k, lbl in DEPS if k.lower() in t.lower()})
        problems = []
        if not fm or "_error" in fm: problems.append("frontmatter ilegible")
        if "name" not in fm: problems.append("sin name")
        if not desc: problems.append("sin description")
        if name != folder: problems.append(f"name≠carpeta ({folder})")
        if len(desc) > 1024: problems.append(">1024 chars")
        rows.append(dict(path=p, name=name, reg=reg, kind=kind, scope=scope, desc=desc, hash=h, lines=t.count("\n"),
                         deps=deps, problems=problems, cap=cap_of(name)))
# marcar espejos y registro
by_hash = collections.defaultdict(list)
for x in rows: by_hash[x["hash"]].append(x)
for x in rows:
    x["registered"] = x["reg"] in registry
    same = [y for y in by_hash[x["hash"]] if y is not x]
    x["twins"] = [y["path"] for y in same]
def avail(x):
    if x["kind"] == "Catálogo en disco":
        return "Registrada (espejo)" if x["registered"] else "En disco, NO registrada"
    if x["kind"] == "Sistema": return "En disco, no registrada (herramienta de sistema)"
    s = "Registrada" if x["registered"] else "En disco, NO registrada"
    if x["scope"].startswith("plugin small-business"): s += "; conectores caídos (403) en esta sesión"
    if x["scope"].startswith("plugin felipe"): s += "; remota (requiere token y MCP)"
    return s
rows.sort(key=lambda x: (x["kind"], x["scope"], x["name"]))
w = []
w.append("# INVENTARIO MAESTRO de Skills\n")
w.append("Generado por `validation/gen_inventory.py` (solo lectura sobre lo existente). "
         "Registro = nombres devueltos por `ListSkills` en esta sesión (`validation/registry-snapshot.txt`).\n")
w.append("> **Archivo en disco ≠ funcionalidad activa.** «Registrada» significa que la sesión la ofrece; no significa probada. "
         "Ninguna Skill de este inventario fue ejecutada en esta auditoría.\n")
cnt = collections.Counter((x["kind"]) for x in rows)
w.append("## Resumen\n")
w.append("| Tipo | SKILL.md en disco |\n|---|---|")
for k, v in sorted(cnt.items()): w.append(f"| {k} | {v} |")
w.append(f"| **Total archivos SKILL.md** | **{len(rows)}** |\n")
w.append(f"Registro de cuenta: **{len(registry)}** nombres. En disco y registradas: **{sum(1 for x in rows if x['registered'])}** archivos "
         f"(las espejo cuentan dos veces). En disco NO registradas: **{sum(1 for x in rows if not x['registered'])}**.\n")
w.append("## Fuera de disco (sin SKILL.md local)\n")
w.append("| Tipo | Elementos | Nota |\n|---|---|---|")
w.append("| Servidas por MCP | Firecrawl: firecrawl, brand-identity, business-contact-research, coupon-codes, design, enrich-lead, fantasy-sports, find-leads, firecrawl-deep-research, flights-and-hotels, job-postings, local-businesses, markets-and-filings, news-coverage, prices-and-plans, property-listings, read-docs, read-literature, seo-audit, shopping, video-transcripts (21). Bird: bird-cli, email-audit (2) | Contenido remoto, no auditable en disco |")
w.append("| Integradas en Claude Code | update-config, keybindings-help, code-review, simplify, fewer-permission-prompts, loop, claude-api, run, plugin-authoring, init, security-review, dataviz (12) | Sin SKILL.md visible |")
w.append("| Skills de Playwright (no registradas) | playwright-cli, playwright-trace, playwright-component-testing | En `node_modules` de herramientas; **no** son Skills activas |")
w.append("| Skills de proyecto | 0 | El repo no tiene `.claude/` |\n")
w.append("## Detalle por Skill\n")
w.append("| Nombre (registro) | Tipo | Ubicación | Alcance | Función (descripción, recortada) | Dependencias (heurística por texto) | Disponibilidad | Conflictos / problemas | Capacidad | Responsable de la capacidad |")
w.append("|---|---|---|---|---|---|---|---|---|---|")
home = "~"
for x in rows:
    loc = x["path"].replace("/root/.claude/", "~/.claude/").replace(SYN, "<cuenta>")
    conf = list(x["problems"])
    if x["twins"]: conf.append(f"copia idéntica ×{len(x['twins'])}")
    c = CAP[x["cap"]]
    dsc = x["desc"][:140].replace("|", "/") + ("…" if len(x["desc"]) > 140 else "")
    w.append(f"| `{x['reg']}` | {x['kind']} | `{loc}` | {x['scope']} | {dsc} | {', '.join(x['deps']) or '—'} | {avail(x)} | {'; '.join(conf) or '—'} | {c[0]} | {c[1]} |")
open(os.path.join(OUT, "INVENTARIO-MAESTRO.md"), "w").write("\n".join(w) + "\n")
# duplicados (parte automática)
d = ["## Duplicados exactos (mismo hash SHA-256) — generado automáticamente\n"]
groups = [g for g in by_hash.values() if len(g) > 1]
d.append(f"{len(groups)} grupos de archivos idénticos.\n")
d.append("| Nombre | Copias | Ubicaciones |\n|---|---|---|")
for g in sorted(groups, key=lambda g: g[0]["name"]):
    d.append(f"| `{g[0]['name']}` | {len(g)} | " + "<br>".join(f"`{y['path'].replace(SYN,'<cuenta>')}`" for y in g) + " |")
open(os.path.join(HERE, "duplicados-auto.md"), "w").write("\n".join(d) + "\n")
print("rows", len(rows), "groups", len(groups), "problems", [(x['name'], x['problems']) for x in rows if x['problems']])
