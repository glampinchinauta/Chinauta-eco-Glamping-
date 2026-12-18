#!/usr/bin/env python3
"""Escáner de secretos de SOLO LECTURA. Imprime tipo + archivo:línea. NUNCA imprime valores.
Uso: python3 -I scan-secrets.py [ruta] [--max-bytes N]
Salida: código 0 si no hay hallazgos, 1 si los hay (útil en CI)."""
import os, re, sys, subprocess
args = [a for a in sys.argv[1:] if not a.startswith("--")]
root = os.path.abspath(args[0] if args else ".")
MAXB = 1_000_000
SKIP = {"node_modules", ".git", "dist", "build", ".next", "coverage", ".venv", "__pycache__", ".firebase", "vendor"}
BIN = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".pdf", ".zip", ".gz", ".woff", ".woff2", ".ttf", ".mp4", ".mov", ".lock", ".lockb")
PATTERNS = [
 ("Clave privada (bloque PEM)", re.compile(r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"), "CRÍTICO"),
 ("AWS access key id", re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "CRÍTICO"),
 ("GitHub token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"), "CRÍTICO"),
 ("Slack token", re.compile(r"\bxox[baprs]-[A-Za-z0-9-]{10,}"), "CRÍTICO"),
 ("Stripe clave LIVE", re.compile(r"\b[sr]k_live_[0-9A-Za-z]{16,}"), "CRÍTICO"),
 ("Stripe clave de prueba", re.compile(r"\b[sr]k_test_[0-9A-Za-z]{16,}"), "MEDIO"),
 ("Google API key (si es la clave web de Firebase es pública por diseño: restringirla)", re.compile(r"\bAIza[0-9A-Za-z_\-]{35}\b"), "INFO"),
 ("JWT embebido", re.compile(r"\beyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"), "ALTO"),
 ("URL con credenciales", re.compile(r"\b[a-z][a-z0-9+.\-]*://[^/\s:@]+:[^/\s:@]{3,}@[^/\s]+", re.I), "ALTO"),
 ("Asignación de secreto literal", re.compile(r"""(?i)\b[\w\-]*(?:password|passwd|secret|api[_\-]?key|access[_\-]?token|auth[_\-]?token|private[_\-]?key)[\w\-]*["']?\s*[:=]\s*["']([^"'\s]{8,})["']"""), "ALTO"),
]
PLACEHOLDER = re.compile(r"(?i)^(?:your|my|xxx|changeme|change_me|example|sample|dummy|placeholder|test|todo|<|\$\{|process\.env|import\.meta|env\.|\*+$|\.\.\.)")
# Valores solo de letras (con guiones/espacios) casi nunca son secretos: textos de interfaz,
# traducciones, atributos como "new-password" o datos de prueba como "una-clave-larga".
# Limitación asumida: una contraseña real compuesta solo por letras no se detecta con este patrón.
WORDS = re.compile(r"[A-Za-zÀ-ÿ]+(?:[-_ ][A-Za-zÀ-ÿ]+)*")
def placeholder(v): return bool(PLACEHOLDER.match(v)) or len(set(v)) <= 2 or bool(WORDS.fullmatch(v))
findings, scanned = [], 0
def files():
    for d, ds, fs in os.walk(root):
        ds[:] = [x for x in ds if x not in SKIP]
        for f in fs:
            p = os.path.join(d, f)
            if f.lower().endswith(BIN) or os.path.islink(p): continue
            try:
                if os.path.getsize(p) > MAXB: continue
            except OSError: continue
            yield p
for p in files():
    try: text = open(p, errors="replace").read()
    except OSError: continue
    scanned += 1
    for i, line in enumerate(text.splitlines(), 1):
        if len(line) > 2000: continue
        for label, rx, sev in PATTERNS:
            m = rx.search(line)
            if not m: continue
            if label.startswith("Asignación") and placeholder(m.group(1)): continue
            findings.append((sev, label, os.path.relpath(p, root), i, len(m.group(0))))
            break
print(f"== Escaneo de secretos en: {os.path.basename(root)}  (archivos de texto revisados: {scanned})")
print("   (los valores NO se imprimen; si hay hallazgos reales: rotar y retirar del repo)")
order = {"CRÍTICO": 0, "ALTO": 1, "MEDIO": 2, "INFO": 3}
for sev, label, f, i, n in sorted(findings, key=lambda x: (order[x[0]], x[2], x[3])):
    print(f"  [{sev}] {label} · {f}:{i} · valor oculto ({n} caracteres)")
if not findings: print("  Sin hallazgos con estos patrones (no garantiza ausencia de secretos).")
print("\n== Higiene del repositorio")
gi = os.path.join(root, ".gitignore")
gtxt = open(gi, errors="replace").read() if os.path.exists(gi) else ""
print(f"  .gitignore: {'existe' if gtxt else 'NO existe'}")
env_ignored = re.search(r"(?m)^\s*/?\.env(\*|\b)", gtxt) is not None
print("  .env ignorado: " + ("sí" if env_ignored else "NO detectado en .gitignore"))
try:
    tracked = subprocess.run(["git", "-C", root, "ls-files"], capture_output=True, text=True, timeout=20).stdout.split()
    risky = [t for t in tracked if re.search(r"(^|/)\.env(\.|$)", t) and not t.endswith((".example", ".sample", ".template"))]
    risky += [t for t in tracked if re.search(r"(?i)(serviceaccount|service-account|credentials?)\S*\.json$|\.pem$|\.p12$", t)]
    if risky:
        for t in sorted(set(risky)): print(f"  [ALTO] archivo sensible versionado en Git: {t}")
    else: print("  Sin archivos .env/credenciales versionados (según git ls-files).")
except Exception: print("  git no disponible: higiene de versionado no verificada.")
print("\nLimitaciones: solo patrones conocidos y árbol de trabajo actual; NO revisa el historial de Git. Para el historial usa una herramienta dedicada (p. ej. gitleaks/trufflehog) si está disponible y autorizada.")
sys.exit(1 if findings else 0)
