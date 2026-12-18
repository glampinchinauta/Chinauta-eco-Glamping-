#!/usr/bin/env python3
"""Valida el resultado de una Skill/subagente ANTES de aceptarlo (solo lectura).
Uso: python3 -I validate_result.py resultado.json --root RUTA_PROYECTO [--project slug]
Comprueba: campos, evidencia de cada afirmación, coherencia de estado, archivo:línea reales, ausencia de secretos, aislamiento de proyecto."""
import sys, os, re, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SECRET = [r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----", r"\bAKIA[0-9A-Z]{16}\b", r"\bgh[pousr]_[A-Za-z0-9]{36,}\b", r"\b[sr]k_live_[0-9A-Za-z]{16,}",
          r"\bxox[baprs]-[A-Za-z0-9-]{10,}", r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}",
          r"(?i)\b[a-z][a-z0-9+.\-]*://[^/\s:@]+:[^/\s:@]{3,}@", r"""(?i)\b[\w\-]*(?:password|passwd|secret|api[_\-]?key|token)[\w\-]*["']?\s*[:=]\s*["']?[A-Za-z0-9/+_\-]{8,}[^\s"']*"""]
PASS = re.compile(r"(?i)\b(pas[oó]|pasan|passed|passing|aprobad[ao]s?|todo\s+ok|sin errores|compila|verde|funciona|funcional)\b")
def strings(o):
    if isinstance(o, str): yield o
    elif isinstance(o, dict):
        for v in o.values(): yield from strings(v)
    elif isinstance(o, list):
        for v in o: yield from strings(v)
def main():
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    root = os.path.abspath(sys.argv[sys.argv.index("--root") + 1]) if "--root" in sys.argv else None
    proj = sys.argv[sys.argv.index("--project") + 1] if "--project" in sys.argv else None
    if root in [os.path.abspath(x) for x in a]: a = [x for x in a if os.path.abspath(x) != root]
    if proj in a: a.remove(proj)
    if not a or not root: print(__doc__); sys.exit(2)
    errs, warns = [], []
    try: r = json.load(open(a[0]))
    except Exception as e: print("ERROR: JSON ilegible:", e); sys.exit(1)
    for k in ("project", "actor", "status", "summary", "evidence", "claims", "findings", "unverified"):
        if k not in r: errs.append(f"falta el campo '{k}'")
    if errs: print("\n".join("✘ " + e for e in errs)); sys.exit(1)
    if r["status"] not in ("ok", "partial", "blocked", "failed"): errs.append("status inválido")
    if proj and r["project"] != proj: errs.append(f"proyecto '{r['project']}' distinto del activo '{proj}' (no se mezclan proyectos)")
    ev = {e["id"]: e for e in r["evidence"] if isinstance(e, dict) and "id" in e}
    for c in r["claims"]:
        e = ev.get(c.get("evidence_id"))
        if e is None: errs.append(f"afirmación sin evidencia: «{c.get('claim','')[:60]}»"); continue
        if PASS.search(c.get("claim", "")) and e.get("exit_code") != 0:
            errs.append(f"afirma éxito pero la evidencia '{e['id']}' tiene exit_code={e.get('exit_code')}")
    if r["status"] == "ok" and any(e.get("exit_code") != 0 for e in ev.values()): errs.append("status=ok pero hay evidencia con exit_code distinto de 0")
    if r["status"] == "ok" and not r["evidence"]: warns.append("status=ok sin ninguna evidencia ejecutada")
    for f in r["findings"]:
        if f.get("severity") not in ("CRITICO", "ALTO", "MEDIO", "BAJO", "INFO"): errs.append(f"severidad inválida: {f.get('severity')}")
        p = f.get("file")
        if p:
            full = os.path.abspath(os.path.join(root, p))
            if not full.startswith(root + os.sep): errs.append(f"hallazgo fuera del proyecto: {p}"); continue
            if not os.path.isfile(full): errs.append(f"hallazgo apunta a archivo inexistente: {p}"); continue
            ln = f.get("line")
            if ln is not None:
                n = sum(1 for _ in open(full, errors="replace"))
                if not (1 <= ln <= max(n, 1)): errs.append(f"{p}:{ln} fuera de rango (el archivo tiene {n} líneas)")
    for s in strings(r):
        for rx in SECRET:
            if re.search(rx, s): errs.append("el resultado contiene un posible secreto (no se muestra el valor)"); break
    if r["status"] == "ok" and not r["unverified"]: warns.append("status=ok y 'unverified' vacío: confirmar que de verdad no queda nada sin verificar")
    for w in warns: print("! " + w)
    for e in errs: print("✘ " + e)
    print("RESULTADO RECHAZADO" if errs else "RESULTADO ACEPTABLE (validación formal; no sustituye la revisión humana)")
    sys.exit(1 if errs else 0)
main()
