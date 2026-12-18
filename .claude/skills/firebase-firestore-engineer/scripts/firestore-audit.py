#!/usr/bin/env python3
"""Auditoría estática de SOLO LECTURA de un proyecto Firebase/Firestore.
Uso: python3 -I firestore-audit.py [ruta-proyecto]
No ejecuta nada del proyecto, no se conecta a Firebase y no imprime valores de secretos."""
import os, re, sys, json
root = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else ".")
SKIP = {"node_modules", ".git", "dist", "build", ".next", ".firebase", "coverage"}
def walk():
    for d, ds, fs in os.walk(root):
        ds[:] = [x for x in ds if x not in SKIP]
        for f in fs: yield os.path.join(d, f)
files = list(walk())
rel = lambda p: os.path.relpath(p, root)
print(f"== Proyecto: {os.path.basename(root)}")
print("== Archivos Firebase detectados")
for name in ("firebase.json", ".firebaserc", "firestore.rules", "firestore.indexes.json", "storage.rules"):
    print(f"  {'✔' if os.path.exists(os.path.join(root, name)) else '✘'} {name}")
print(f"  {'✔' if os.path.isdir(os.path.join(root,'functions')) else '✘'} functions/")
rules_path = os.path.join(root, "firestore.rules")
findings = []
if os.path.exists(rules_path):
    lines = open(rules_path, errors="replace").read().splitlines()
    print(f"\n== firestore.rules ({len(lines)} líneas)")
    # Detecta cada sentencia `allow ...;` en cualquier posición y aunque ocupe varias líneas.
    # Los comentarios // se reemplazan por espacios para conservar los números de línea.
    raw = "\n".join(lines)
    clean = re.sub(r"//[^\n]*", lambda m: " " * len(m.group(0)), raw)
    allows = [(clean.count("\n", 0, m.start()) + 1, " ".join(m.group(0).split()))
              for m in re.finditer(r"\ballow\b[^;]*;", clean)]
    print(f"  reglas allow: {len(allows)}")
    only_deny = allows and all(re.search(r"if\s+false\s*;", l) for _, l in allows)
    if only_deny: print("  ℹ todas las reglas allow son 'if false': acceso directo de clientes denegado (la autorización debe estar en el servidor).")
    for i, l in allows:
        if re.search(r"if\s+true\s*;", l): findings.append(("CRÍTICO", f"firestore.rules:{i}", "allow … if true (acceso abierto)"))
        elif re.search(r"if\s+request\.auth\s*!=\s*null\s*;", l): findings.append(("ALTO", f"firestore.rules:{i}", "solo exige estar autenticado (sin propiedad ni rol)"))
        if re.search(r"request\.time\s*<", l): findings.append(("ALTO", f"firestore.rules:{i}", "regla temporal de prueba (expira por fecha)"))
    for i, l in enumerate(lines, 1):
        if not only_deny and re.search(r"match\s*/\{document=\*\*\}", l): findings.append(("MEDIO", f"firestore.rules:{i}", "comodín {document=**}: verificar que no abra de más"))
    if not allows: findings.append(("INFO", "firestore.rules", "sin reglas allow: todo denegado"))
else:
    findings.append(("INFO", "firestore.rules", "no existe en el proyecto"))
# colecciones referenciadas en código
pat = re.compile(r"\b(?:collection|collectionGroup|doc)\(\s*(?:[A-Za-z_.]+\s*,\s*)?['\"`]([A-Za-z0-9_\-/{}$.]+)['\"`]")
cols = {}
for p in files:
    if p.endswith((".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")):
        try: t = open(p, errors="replace").read()
        except OSError: continue
        for m in pat.finditer(t):
            cols.setdefault(m.group(1).split("/")[0], set()).add(rel(p))
sdk = {"cliente (firebase/…)": 0, "admin (firebase-admin)": 0}
for p in files:
    if p.endswith((".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")):
        try: t = open(p, errors="replace").read()
        except OSError: continue
        if re.search(r"from\s+['\"]firebase/(firestore|auth|app)", t): sdk["cliente (firebase/…)"] += 1
        if re.search(r"firebase-admin", t): sdk["admin (firebase-admin)"] += 1
print("\n== Uso de SDK (nº de archivos)"); [print(f"  {k}: {v}") for k, v in sdk.items()]
print("\n== Colecciones referenciadas en código (heurística)")
for c, fs_ in sorted(cols.items()): print(f"  {c}  ← {', '.join(sorted(fs_)[:3])}{' …' if len(fs_) > 3 else ''}")
if not cols: print("  (ninguna con nombre literal detectada)")
dyn = 0
dpat = re.compile(r"\b(?:collection|collectionGroup)\(\s*(?![\s'\"`])")
for p in files:
    if p.endswith((".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")):
        try: dyn += len(dpat.findall(open(p, errors="replace").read()))
        except OSError: pass
if dyn: print(f"  ! {dyn} llamadas collection(...) con nombre dinámico (variable/expresión): revisar a mano")
idx = os.path.join(root, "firestore.indexes.json")
if os.path.exists(idx):
    try:
        n = len(json.load(open(idx)).get("indexes", [])); print(f"\n== Índices compuestos declarados: {n}")
    except Exception as e: findings.append(("MEDIO", "firestore.indexes.json", f"JSON inválido: {e}"))
else:
    findings.append(("INFO", "firestore.indexes.json", "no existe: los índices compuestos no están versionados"))
if sdk["cliente (firebase/…)"] and sdk["admin (firebase-admin)"]:
    findings.append(("INFO", "arquitectura", "usa SDK cliente y Admin: auditar reglas Y autorización del servidor"))
print("\n== Hallazgos (automáticos, requieren revisión humana)")
order = {"CRÍTICO": 0, "ALTO": 1, "MEDIO": 2, "INFO": 3}
for s, loc, msg in sorted(findings, key=lambda x: order[x[0]]): print(f"  [{s}] {loc} · {msg}")
print("\nLimitaciones: análisis estático; no valida semántica de reglas, no usa el emulador y no accede a la consola.")
