#!/usr/bin/env python3
"""Valida las Skills NUEVAS de skills/ (solo lectura). Uso: python3 -I validate_skills.py"""
import os, re, sys, yaml
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.path.dirname(HERE); SK = os.path.join(LIB, "skills")
registry = set(open(os.path.join(HERE, "registry-snapshot.txt")).read().split())
NAME = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
errs, warns, ok = [], [], []
names = sorted(d for d in os.listdir(SK) if os.path.isdir(os.path.join(SK, d)))
def chk(c, good, bad, sev="E"):
    (ok if c else (errs if sev == "E" else warns)).append(good if c else bad)
for n in names:
    d = os.path.join(SK, n); p = os.path.join(d, "SKILL.md"); tag = f"[{n}]"
    if not os.path.exists(p): errs.append(f"{tag} falta SKILL.md"); continue
    t = open(p).read(); m = re.match(r"---\n(.*?)\n---\n", t, re.S)
    chk(bool(m), f"{tag} frontmatter presente", f"{tag} sin frontmatter"); 
    if not m: continue
    try: fm = yaml.safe_load(m.group(1)); chk(isinstance(fm, dict), f"{tag} YAML válido", f"{tag} YAML no es un mapa")
    except Exception as e: errs.append(f"{tag} YAML inválido: {e}"); continue
    chk(fm.get("name") == n, f"{tag} name == carpeta", f"{tag} name '{fm.get('name')}' != carpeta")
    chk(bool(NAME.match(str(fm.get("name", "")))) and len(str(fm.get("name"))) <= 64, f"{tag} name cumple especificación (a-z0-9-, ≤64)", f"{tag} name inválido")
    desc = str(fm.get("description", "")); chk(0 < len(desc) <= 1024, f"{tag} description {len(desc)} chars (1-1024)", f"{tag} description fuera de rango ({len(desc)})")
    chk(len(desc) <= 450, f"{tag} description concisa", f"{tag} description larga ({len(desc)}): afecta al listado", "W")
    extra = set(fm) - {"name", "description", "license", "compatibility", "metadata", "allowed-tools"}
    chk(not extra, f"{tag} solo campos de frontmatter conocidos", f"{tag} campos no estándar: {extra}")
    lines = t.count("\n"); chk(lines < 500, f"{tag} SKILL.md {lines} líneas (<500)", f"{tag} SKILL.md demasiado largo ({lines})")
    # rutas referenciadas
    refs = set(re.findall(r"`((?:references|scripts|examples|tests)/[A-Za-z0-9_.\-/]+)`", t))
    for r in sorted(refs):
        chk(os.path.exists(os.path.join(d, r)), f"{tag} ref existe: {r}", f"{tag} REFERENCIA ROTA: {r}")
    # referencias a archivos de references/ dentro de references/ y tablas
    # dependencias (otras Skills mencionadas entre comillas invertidas)
    for tok in sorted(set(re.findall(r"`([a-z][a-z0-9\-]+)`", t))):
        if tok in names and tok != n: ok.append(f"{tag} depende de Skill hermana: {tok} (existe en la biblioteca)")
        elif tok in registry or tok in ("security-review",):
            ok.append(f"{tag} menciona Skill preexistente: {tok} (registrada)")
    for dep in ("firebase-firestore-engineer", "qa-testing-engineer", "security-owasp-engineer", "cto-universal"):
        if dep in t and dep != n and dep not in names: errs.append(f"{tag} depende de Skill inexistente: {dep}")
    # archivos vacíos / scripts
    for dd, _, fs in os.walk(d):
        for f in fs:
            fp = os.path.join(dd, f); rel = os.path.relpath(fp, LIB)
            if os.path.getsize(fp) == 0: errs.append(f"[{rel}] archivo vacío")
            if f.endswith(".py"):
                try: compile(open(fp).read(), fp, "exec"); ok.append(f"[{rel}] sintaxis Python válida")
                except SyntaxError as e: errs.append(f"[{rel}] error de sintaxis: {e}")
            if f.endswith(".sh"):
                rc = os.system(f"bash -n '{fp}'"); chk(rc == 0, f"[{rel}] sintaxis bash válida", f"[{rel}] sintaxis bash inválida")
                chk(os.access(fp, os.X_OK), f"[{rel}] ejecutable", f"[{rel}] sin permiso de ejecución", "W")
for dd, _, fs in os.walk(LIB):
    for f in fs:
        fp = os.path.join(dd, f)
        if os.path.getsize(fp) == 0: errs.append(f"[{os.path.relpath(fp, LIB)}] archivo vacío")
print(f"Skills nuevas: {', '.join(names)}")
print(f"\nOK ({len(ok)}):"); [print("  ✔", x) for x in ok]
print(f"\nAVISOS ({len(warns)}):"); [print("  !", x) for x in warns]
print(f"\nERRORES ({len(errs)}):"); [print("  ✘", x) for x in errs]
sys.exit(1 if errs else 0)
