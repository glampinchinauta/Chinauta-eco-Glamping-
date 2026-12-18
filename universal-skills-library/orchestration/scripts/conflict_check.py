#!/usr/bin/env python3
"""Detector de conflictos y duplicaciones (solo lectura).
Uso: python3 -I conflict_check.py --table routing-table.yaml --registry registry.txt --skills DIR [--skills DIR ...] [--against ROOT ...] [--threshold 0.30]
Comprueba: capacidades duplicadas, responsables inexistentes, colisión de nombres, y solape de descripciones (Jaccard) entre --skills y --against."""
import sys, os, re, yaml, unicodedata
def arg(name, many=False):
    v = [sys.argv[i + 1] for i, x in enumerate(sys.argv) if x == name and i + 1 < len(sys.argv)]
    return v if many else (v[0] if v else None)
def norm(s): return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")
STOP = set("para como cuando usar este esta estos unas unos desde sobre entre tambien cada otro otra todo todos mismo with that this from into when your using their have will para pedir pide hacer sistema proyecto proyectos".split())
def toks(s): return {w for w in re.findall(r"[a-z]{4,}", norm(s)) if w not in STOP}
def skills_in(root):
    out = {}
    for d, _, fs in os.walk(root):
        if "node_modules" in d: continue
        if "SKILL.md" in fs:
            t = open(os.path.join(d, "SKILL.md"), errors="replace").read(); m = re.match(r"---\n(.*?)\n---", t, re.S)
            try: fm = yaml.safe_load(m.group(1)) if m else {}
            except Exception: fm = {}
            out[os.path.join(d, "SKILL.md")] = (str((fm or {}).get("name", os.path.basename(d))), " ".join(str((fm or {}).get("description", "")).split()))
    return out
table = yaml.safe_load(open(arg("--table"))); registry = set(open(arg("--registry")).read().split())
new = {}; [new.update(skills_in(r)) for r in arg("--skills", True)]
against = {}; [against.update(skills_in(r)) for r in (arg("--against", True) or [])]
thr = float(arg("--threshold") or 0.30); errs, warns, info = [], [], []
ids = [c["id"] for c in table["capabilities"]]
for i in set(ids):
    if ids.count(i) > 1: errs.append(f"capacidad duplicada en la tabla: {i}")
newnames = {n for n, _ in new.values()}
for c in table["capabilities"]:
    o, av = c["owner"], c["availability"]
    if o is None:
        (info if av == "missing" else errs).append(f"capacidad sin responsable: {c['id']} ({av})"); continue
    if av == "library-draft" and o not in newnames: errs.append(f"{c['id']}: responsable '{o}' marcado library-draft pero no existe en --skills")
    if av == "registered" and o not in registry and ":" not in o: warns.append(f"{c['id']}: responsable '{o}' no está en el registro de la cuenta (¿integrada o de plugin?)")
for c in table["capabilities"]:
    for s in c.get("support", []):
        if s == c["owner"]: errs.append(f"{c['id']}: el responsable figura también como apoyo")
owners = [c["owner"] for c in table["capabilities"] if c["owner"]]
for o in set(owners):
    k = [c["id"] for c in table["capabilities"] if c["owner"] == o]
    if len(k) > 1: info.append(f"'{o}' es responsable de varias capacidades: {k} (revisar que no sea sobrecarga)")
for n in sorted(newnames):
    if n in registry: errs.append(f"COLISIÓN de nombre con una Skill registrada: {n}")
    if sum(1 for x, _ in against.values() if x == n): errs.append(f"COLISIÓN de nombre con una Skill existente en disco: {n}")
pairs = []
for p1, (n1, d1) in new.items():
    t1 = toks(d1)
    for p2, (n2, d2) in against.items():
        t2 = toks(d2)
        if not t1 or not t2: continue
        j = len(t1 & t2) / len(t1 | t2)
        if j >= thr: pairs.append((j, n1, n2, sorted(t1 & t2)[:8]))
for j, a, b, w in sorted(pairs, reverse=True): warns.append(f"solape de descripción {j:.2f}: {a} ↔ {b} (términos: {', '.join(w)})")
print(f"Skills nuevas analizadas: {len(new)} · contra {len(against)} existentes · umbral {thr}")
for x in info: print("ℹ " + x)
for x in warns: print("! " + x)
for x in errs: print("✘ " + x)
print("CONFLICTOS: %d error(es), %d aviso(s)" % (len(errs), len(warns))); sys.exit(1 if errs else 0)
