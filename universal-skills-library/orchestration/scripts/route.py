#!/usr/bin/env python3
"""Enrutador determinista de peticiones -> Skill responsable. SIN IA, SIN red, SOLO LECTURA.
Uso: python3 -I route.py "petición" [--project slug] [--json] [--table ruta.yaml]
No ejecuta ninguna Skill ni agente: solo recomienda y avisa de autorizaciones necesarias."""
import sys, os, re, json, unicodedata, yaml
HERE = os.path.dirname(os.path.abspath(__file__))
def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if unicodedata.category(c) != "Mn")
def load(table=None):
    return yaml.safe_load(open(table or os.path.join(HERE, "..", "routing-table.yaml")))
def has_phrase(text, phrase):
    ph = norm(str(phrase))
    return re.search(r"(?<![a-z0-9])" + re.escape(ph) + r"(?![a-z0-9])", text) is not None
def route(prompt, table=None, project=None):
    t = load(table); text = norm(prompt)
    hits = []
    for c in t["capabilities"]:
        found = [tr for tr in c["triggers"] if has_phrase(text, tr)]
        if found:
            score = sum(1 + len(str(tr).split()) - 1 for tr in found)
            hits.append((score, c, found))
    hits.sort(key=lambda x: -x[0])
    auth = []
    for level in ("L4", "L3"):
        for group in t.get("authorization_triggers", {}).get(level, []):
            f = [g for g in group if has_phrase(text, g)]
            if f: auth.append({"level": level, "matched": f})
    out = {"prompt_chars": len(prompt), "project": project, "matches": [], "requires_authorization": auth, "status": None, "notes": []}
    for score, c, found in hits:
        out["matches"].append({"capability": c["id"], "name": c["name"], "owner": c["owner"], "availability": c["availability"],
                               "support": c.get("support", []), "score": score, "matched_triggers": found, **({"note": c["note"]} if c.get("note") else {})})
    if not hits:
        out["status"] = "SIN_COINCIDENCIA"; out["notes"].append("Ninguna capacidad coincide: pedir aclaración o tratar como tarea general; no inventar responsable.")
    else:
        top = hits[0][0]; tied = [h for h in hits if h[0] == top]
        owners = {h[1]["owner"] for h in tied}
        if len(owners) > 1:
            out["status"] = "AMBIGUO"; out["notes"].append("Empate entre responsables distintos: aplicar precedencia (proyecto > biblioteca > plugin > integrada) o preguntar al usuario.")
        else:
            out["status"] = "OK"
        prim = hits[0][1]
        if prim["owner"] is None:
            out["status"] = "SIN_RESPONSABLE"; out["notes"].append(f"La capacidad '{prim['id']}' no tiene responsable: informarlo; no improvisar una Skill.")
        elif prim["availability"] in ("library-draft", "on-disk-not-registered"):
            out["notes"].append(f"'{prim['owner']}' existe pero puede no estar instalada/registrada en esta sesión: verificar antes de invocarla.")
        if len(hits) > 1: out["notes"].append("Petición multi-capacidad: dividir en subtareas, un responsable por subtarea.")
    if project: out["notes"].append(f"Contexto de proyecto '{project}': las reglas de su overlay proj-{project} (si existe) mandan sobre las de la biblioteca.")
    if auth: out["notes"].append("Hay intención de acción de riesgo: NO ejecutar sin autorización explícita por acción (ver PERMISOS.md).")
    return out
if __name__ == "__main__":
    a = [x for x in sys.argv[1:] if not x.startswith("--")]
    proj = sys.argv[sys.argv.index("--project") + 1] if "--project" in sys.argv else None
    tab = sys.argv[sys.argv.index("--table") + 1] if "--table" in sys.argv else None
    if proj and proj in a: a.remove(proj)
    if tab and tab in a: a.remove(tab)
    if not a: print(__doc__); sys.exit(2)
    r = route(a[0], tab, proj)
    if "--json" in sys.argv: print(json.dumps(r, ensure_ascii=False, indent=2))
    else:
        print(f"Estado: {r['status']}")
        for m in r["matches"]: print(f"  - {m['capability']}: responsable={m['owner']} [{m['availability']}] apoyo={m['support']} coincidencias={m['matched_triggers']}")
        for x in r["requires_authorization"]: print(f"  ! Autorización {x['level']} requerida por: {x['matched']}")
        for n in r["notes"]: print(f"  · {n}")
