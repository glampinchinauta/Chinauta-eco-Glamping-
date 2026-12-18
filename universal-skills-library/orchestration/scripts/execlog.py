#!/usr/bin/env python3
"""Registro de ejecución a prueba de manipulación (JSON Lines + cadena de hashes SHA-256).
  execlog.py append --log F --run R --project P --actor A --action X --level L0..L4 --target T --result ok|error|blocked|skipped
                    [--auth-ref REF --auth-by QUIEN --auth-scope ALCANCE] [--cmd C --exit N] [--notes N]
  execlog.py verify --log F
Reglas: L3/L4 exigen autorización; un registro = un proyecto; los secretos se redactan antes de escribir."""
import sys, os, re, json, hashlib, datetime, argparse
SECRET = [("clave-privada", r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"), ("aws", r"\bAKIA[0-9A-Z]{16}\b"), ("github", r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"),
          ("stripe-live", r"\b[sr]k_live_[0-9A-Za-z]{16,}"), ("slack", r"\bxox[baprs]-[A-Za-z0-9-]{10,}"), ("google-key", r"\bAIza[0-9A-Za-z_\-]{35}\b"),
          ("jwt", r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
          ("credencial-en-url", r"(?i)\b[a-z][a-z0-9+.\-]*://[^/\s:@]+:[^/\s:@]{3,}@"),
          ("asignacion-secreto", r"""(?i)\b[\w\-]*(?:password|passwd|secret|api[_\-]?key|token)[\w\-]*["']?\s*[:=]\s*["']?[A-Za-z0-9/+_\-]{8,}[^\s"']*""")]
def redact(v):
    if isinstance(v, str):
        for n, rx in SECRET: v = re.sub(rx, f"[REDACTED:{n}]", v)
        return v
    if isinstance(v, dict): return {k: redact(x) for k, x in v.items()}
    if isinstance(v, list): return [redact(x) for x in v]
    return v
def chash(e):
    d = {k: v for k, v in e.items() if k != "hash"}
    return hashlib.sha256(json.dumps(d, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
def read(path):
    if not os.path.exists(path): return []
    return [json.loads(l) for l in open(path, encoding="utf-8") if l.strip()]
def verify(path):
    prev, n = "GENESIS", 0
    for i, e in enumerate(read(path), 1):
        n = i
        if e.get("seq") != i: return False, f"seq roto en línea {i}"
        if e.get("prev_hash") != prev: return False, f"cadena rota en línea {i} (prev_hash)"
        if chash(e) != e.get("hash"): return False, f"entrada alterada en línea {i}"
        prev = e["hash"]
    return True, f"{n} entradas, cadena íntegra"
def main():
    ap = argparse.ArgumentParser(); sp = ap.add_subparsers(dest="cmd", required=True)
    a = sp.add_parser("append"); v = sp.add_parser("verify"); v.add_argument("--log", required=True)
    for k in ("log", "run", "project", "actor", "action", "level", "target", "result"): a.add_argument("--" + k, required=True)
    for k in ("auth-ref", "auth-by", "auth-scope", "cmd", "exit", "notes"): a.add_argument("--" + k)
    x = ap.parse_args()
    if x.cmd == "verify":
        ok, msg = verify(x.log); print(("ÍNTEGRO: " if ok else "ALTERADO: ") + msg); sys.exit(0 if ok else 1)
    if x.level not in ("L0", "L1", "L2", "L3", "L4"): print("nivel inválido"); sys.exit(2)
    if x.result not in ("ok", "error", "blocked", "skipped"): print("result inválido"); sys.exit(2)
    prev_entries = read(x.log)
    if prev_entries and any(e["project"] != x.project for e in prev_entries):
        print("RECHAZADO: el registro contiene otro proyecto (no se mezclan proyectos)"); sys.exit(3)
    if prev_entries:
        ok, msg = verify(x.log)
        if not ok: print("RECHAZADO: registro previo alterado: " + msg); sys.exit(4)
    auth = None
    if x.auth_ref: auth = {"ref": x.auth_ref, "by": x.auth_by or "", "scope": x.auth_scope or ""}
    if x.level in ("L3", "L4") and x.result == "ok" and not (auth and auth["by"] and auth["scope"]):
        print(f"RECHAZADO: una acción {x.level} con resultado ok exige autorización (ref, by, scope)"); sys.exit(3)
    e = {"seq": len(prev_entries) + 1, "ts": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "run_id": x.run,
         "project": x.project, "actor": x.actor, "action": x.action, "level": x.level, "target": x.target, "authorization": auth,
         "result": x.result, "evidence": ({"command": x.cmd, "exit_code": int(x.exit)} if x.cmd is not None and x.exit is not None else None),
         "notes": x.notes or "", "prev_hash": prev_entries[-1]["hash"] if prev_entries else "GENESIS"}
    e = redact(e); e["hash"] = chash(e)
    os.makedirs(os.path.dirname(os.path.abspath(x.log)), exist_ok=True)
    with open(x.log, "a", encoding="utf-8") as f: f.write(json.dumps(e, ensure_ascii=False) + "\n")
    print(f"registrado seq={e['seq']} hash={e['hash'][:12]}…")
main()
