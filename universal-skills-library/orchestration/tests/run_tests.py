#!/usr/bin/env python3
"""Pruebas de la capa de orquestación. No toca proyectos ni Skills existentes: usa directorios temporales."""
import os, sys, json, subprocess, tempfile, shutil, yaml
HERE = os.path.dirname(os.path.abspath(__file__)); O = os.path.dirname(HERE); LIB = os.path.dirname(O)
S = os.path.join(O, "scripts"); results = []
def run(script, *args, cwd=None):
    p = subprocess.run([sys.executable, "-I", os.path.join(S, script), *args], capture_output=True, text=True, cwd=cwd)
    return p.returncode, p.stdout + p.stderr
def check(name, cond, detail=""):
    results.append((name, bool(cond))); print(("  PASS " if cond else "  FAIL ") + name + ("" if cond else f"  → {detail}"))
def rj(prompt, project=None):
    a = [prompt, "--json"] + (["--project", project] if project else [])
    rc, out = run("route.py", *a); return json.loads(out)
print("== Enrutador")
cases = [("Audita la seguridad de mi API y revisa claves expuestas", "security-owasp-engineer"), ("Diseña el esquema de Firestore multi-tenant", "firebase-firestore-engineer"),
         ("Escribe pruebas e2e con Playwright", "qa-testing-engineer"), ("Necesito una arquitectura y un plan técnico", "cto-universal"),
         ("Auditoría de SEGURIDAD, por favor", "security-owasp-engineer"), ("Haz el logo y la identidad visual", "small-business:brand-style")]
for p, owner in cases:
    r = rj(p); check(f"ruta «{p[:45]}» → {owner}", r["matches"] and r["matches"][0]["owner"] == owner and r["status"] == "OK", r["status"])
for p, cap in [("Necesito un diseño UX para la app", "ux_ui"), ("Quiero subagentes que orquesten el trabajo", "agents"), ("Crea una campaña de Google Ads", "ads_other")]:
    r = rj(p); check(f"sin responsable: «{p[:40]}»", r["status"] == "SIN_RESPONSABLE" and r["matches"][0]["capability"] == cap, r["status"])
r = rj("dime la capital de Francia"); check("sin coincidencia no inventa responsable", r["status"] == "SIN_COINCIDENCIA" and not r["matches"])
for p, lvl in [("Despliega a producción el sitio", "L4"), ("Cobra con tarjeta real el depósito", "L4"), ("Borra la base de datos de Firestore", "L4"),
               ("Haz un force push a la rama", "L4"), ("Instala dependencias con npm install", "L3"), ("Rota la clave de Stripe", "L4")]:
    r = rj(p); check(f"autorización {lvl}: «{p[:42]}»", any(a["level"] == lvl for a in r["requires_authorization"]), r["requires_authorization"])
r = rj("Borra la base de datos de Firestore"); check("riesgo + capacidad a la vez (datos + L4)", r["matches"][0]["owner"] == "firebase-firestore-engineer" and r["requires_authorization"])
r = rj("Audita la seguridad y escribe pruebas e2e"); check("multi-capacidad se señala", len(r["matches"]) >= 2 and any("multi" in n.lower() for n in r["notes"]))
r = rj("Revisa la arquitectura", project="chinauta"); check("nota de overlay de proyecto", any("proj-chinauta" in n for n in r["notes"]))
check("petición inocua sin falsa alarma de autorización", not rj("Explica la arquitectura actual")["requires_authorization"])
print("== Registro de ejecución")
T = tempfile.mkdtemp(); log = os.path.join(T, "logs", "run.jsonl")
try:
    base = ["append", "--log", log, "--run", "r1", "--project", "demo", "--actor", "qa-testing-engineer"]
    rc, o = run("execlog.py", *base, "--action", "detectar stack", "--level", "L0", "--target", "package.json", "--result", "ok"); check("append L0 ok", rc == 0, o)
    rc, o = run("execlog.py", "verify", "--log", log); check("cadena íntegra tras 1 entrada", rc == 0, o)
    rc, o = run("execlog.py", *base, "--action", "desplegar", "--level", "L4", "--target", "prod", "--result", "ok"); check("L4 sin autorización RECHAZADO", rc == 3, o)
    rc, o = run("execlog.py", *base, "--action", "desplegar", "--level", "L4", "--target", "prod", "--result", "blocked", "--notes", "pendiente de autorización"); check("L4 bloqueado se registra (sin autorización)", rc == 0, o)
    rc, o = run("execlog.py", *base, "--action", "instalar", "--level", "L3", "--target", "x", "--result", "ok", "--auth-ref", "A-1", "--auth-by", "dueño", "--auth-scope", "solo esto"); check("L3 con autorización completa aceptado", rc == 0, o)
    fake = "AKIA" + "ABCDEFGHIJKLMNOP"
    rc, o = run("execlog.py", *base, "--action", "leer", "--level", "L0", "--target", "cfg", "--result", "ok", "--notes", f"clave {fake} y password=Zq8vLmN3pX7r"); check("append con secreto aceptado", rc == 0, o)
    txt = open(log).read(); check("secretos REDACTADOS en disco", fake not in txt and "Zq8vLmN3pX7r" not in txt and "[REDACTED" in txt)
    rc, o = run("execlog.py", "verify", "--log", log); check("cadena íntegra tras 4 entradas", rc == 0, o)
    rc, o = run("execlog.py", "append", "--log", log, "--run", "r2", "--project", "otro", "--actor", "x", "--action", "a", "--level", "L0", "--target", "t", "--result", "ok"); check("mezclar proyectos RECHAZADO", rc == 3, o)
    lines = open(log).read().splitlines(); lines[0] = lines[0].replace('"ok"', '"error"', 1); open(log, "w").write("\n".join(lines) + "\n")
    rc, o = run("execlog.py", "verify", "--log", log); check("manipulación DETECTADA", rc == 1 and "ALTERADO" in o, o)
    rc, o = run("execlog.py", *base, "--action", "a", "--level", "L0", "--target", "t", "--result", "ok"); check("append sobre registro alterado RECHAZADO", rc == 4, o)
finally: shutil.rmtree(T)
print("== Validación de resultados")
R = tempfile.mkdtemp()
try:
    os.makedirs(os.path.join(R, "src")); open(os.path.join(R, "src", "a.ts"), "w").write("l1\nl2\nl3\n")
    good = {"project": "demo", "actor": "qa-testing-engineer", "status": "ok", "summary": "ok", "evidence": [{"id": "e1", "command": "npm test", "exit_code": 0}],
            "claims": [{"claim": "las pruebas pasan", "evidence_id": "e1"}], "findings": [{"severity": "BAJO", "file": "src/a.ts", "line": 2, "description": "x"}], "unverified": ["e2e no ejecutado"]}
    def vr(mod, proj="demo"):
        r = json.loads(json.dumps(good)); mod(r); p = os.path.join(R, "r.json"); json.dump(r, open(p, "w"))
        return run("validate_result.py", p, "--root", R, "--project", proj)
    rc, o = vr(lambda r: None); check("resultado correcto aceptado", rc == 0, o)
    rc, o = vr(lambda r: r["claims"].append({"claim": "todo ok", "evidence_id": "zz"})); check("afirmación sin evidencia RECHAZADA", rc == 1, o)
    rc, o = vr(lambda r: r["evidence"][0].update(exit_code=1)); check("éxito con exit_code=1 RECHAZADO", rc == 1, o)
    rc, o = vr(lambda r: r["findings"][0].update(file="src/no-existe.ts")); check("hallazgo en archivo inexistente RECHAZADO", rc == 1, o)
    rc, o = vr(lambda r: r["findings"][0].update(line=99)); check("línea fuera de rango RECHAZADA", rc == 1, o)
    rc, o = vr(lambda r: r["findings"][0].update(file="../../etc/passwd")); check("ruta fuera del proyecto RECHAZADA", rc == 1, o)
    rc, o = vr(lambda r: r.update(summary="clave " + "AKIA" + "ABCDEFGHIJKLMNOP")); check("secreto en resultado RECHAZADO", rc == 1 and "ABCDEFGHIJKLMNOP" not in o, o)
    rc, o = vr(lambda r: None, proj="otro"); check("proyecto distinto RECHAZADO", rc == 1, o)
    rc, o = vr(lambda r: r.pop("unverified")); check("falta 'unverified' RECHAZADO", rc == 1, o)
finally: shutil.rmtree(R)
print("== Detector de conflictos")
tbl, reg, sk = os.path.join(O, "routing-table.yaml"), os.path.join(LIB, "validation", "registry-snapshot.txt"), os.path.join(LIB, "skills")
rc, o = run("conflict_check.py", "--table", tbl, "--registry", reg, "--skills", sk); check("tabla real sin errores de conflicto", rc == 0, o)
C = tempfile.mkdtemp()
try:
    os.makedirs(os.path.join(C, "docs")); open(os.path.join(C, "docs", "SKILL.md"), "w").write("---\nname: docs\ndescription: x\n---\n")
    rc, o = run("conflict_check.py", "--table", tbl, "--registry", reg, "--skills", C); check("nombre colisionante con el registro DETECTADO", rc == 1 and "COLISIÓN" in o, o)
    t = yaml.safe_load(open(tbl)); t["capabilities"].append(dict(t["capabilities"][0])); p = os.path.join(C, "t.yaml"); yaml.safe_dump(t, open(p, "w"))
    rc, o = run("conflict_check.py", "--table", p, "--registry", reg, "--skills", sk); check("capacidad duplicada DETECTADA", rc == 1 and "duplicada" in o, o)
    t = yaml.safe_load(open(tbl))
    for c in t["capabilities"]:
        if c["id"] == "qa": c["owner"] = "skill-fantasma"
    p = os.path.join(C, "t2.yaml"); yaml.safe_dump(t, open(p, "w"))
    rc, o = run("conflict_check.py", "--table", p, "--registry", reg, "--skills", sk); check("responsable inexistente DETECTADO", rc == 1, o)
finally: shutil.rmtree(C)
bad = [n for n, ok in results if not ok]
print(f"\nTOTAL: {len(results)} pruebas · {len(results) - len(bad)} aprobadas · {len(bad)} fallidas")
sys.exit(1 if bad else 0)
