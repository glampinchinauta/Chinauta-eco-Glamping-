#!/usr/bin/env bash
# Autoprueba del escáner: planta secretos FALSOS en un directorio temporal y comprueba que
# (1) se detectan y (2) sus valores jamás aparecen en la salida. No toca ningún proyecto.
set -u
HERE="$(cd "$(dirname "$0")/.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
AWS="AKIA""ABCDEFGHIJKLMNOP"          # valor ficticio formado en tiempo de ejecución
SK="sk_live_""abcdefghijklmnop1234"
PW="Zq8vLmN3pX7r"
printf 'const a = "%s";\nconst s = "%s";\nconst password = "%s";\nconst ok = process.env.API_KEY;\nconst p2 = "password: your-password-here";\nconst password2 = "una-clave-larga";\n' "$AWS" "$SK" "$PW" > "$T/app.js"
printf 'API_KEY=%s\n' "$PW" > "$T/.env"
(cd "$T" && git init -q && git add -A 2>/dev/null)
OUT="$(python3 -I "$HERE/scripts/scan-secrets.py" "$T")"; RC=$?
fail=0
chk(){ if [ "$1" = ok ]; then echo "  OK   $2"; else echo "  FALLO $2"; fail=1; fi; }
[ $RC -eq 1 ] && chk ok "código de salida 1 con hallazgos" || chk no "código de salida 1 con hallazgos"
echo "$OUT" | grep -q "AWS access key" && chk ok "detecta AWS key" || chk no "detecta AWS key"
echo "$OUT" | grep -q "Stripe clave LIVE" && chk ok "detecta Stripe live" || chk no "detecta Stripe live"
echo "$OUT" | grep -q "Asignación de secreto literal" && chk ok "detecta asignación literal" || chk no "detecta asignación literal"
echo "$OUT" | grep -q "archivo sensible versionado en Git: .env" && chk ok "detecta .env versionado" || chk no "detecta .env versionado"
echo "$OUT" | grep -q "app.js:5" && chk no "ignora placeholders (línea 5 no debe reportarse)" || chk ok "ignora placeholders (línea 5 no debe reportarse)"
echo "$OUT" | grep -q "app.js:6" && chk no "ignora textos solo-letras (línea 6)" || chk ok "ignora textos solo-letras (línea 6)"
echo "$OUT" | grep -q "app.js:4" && chk no "ignora process.env (línea 4)" || chk ok "ignora process.env (línea 4)"
for v in "$AWS" "$SK" "$PW"; do echo "$OUT" | grep -qF "$v" && chk no "NO filtra valores en la salida" || true; done
echo "$OUT" | grep -qF "ABCDEFGHIJKLMNOP" && chk no "NO filtra fragmentos" || chk ok "NO filtra valores ni fragmentos en la salida"
[ $fail -eq 0 ] && echo "AUTOPRUEBA: APROBADA" || echo "AUTOPRUEBA: FALLÓ"
exit $fail
