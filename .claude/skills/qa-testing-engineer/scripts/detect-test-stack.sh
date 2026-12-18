#!/usr/bin/env bash
# Detecta herramientas de prueba de un proyecto. SOLO LECTURA: no instala ni ejecuta pruebas.
# Uso: detect-test-stack.sh [ruta-proyecto]
set -u
cd "${1:-.}" 2>/dev/null || { echo "Ruta inválida" >&2; exit 2; }
echo "== Proyecto: $(basename "$(pwd)")"
echo "== Gestor de paquetes"
for f in bun.lock bun.lockb pnpm-lock.yaml yarn.lock package-lock.json requirements.txt pyproject.toml go.mod Cargo.toml composer.json; do [ -e "$f" ] && echo "  - $f"; done
echo "== Configuraciones de prueba"
found=0
for f in playwright.config.* vitest.config.* jest.config.* cypress.config.* .mocharc.* pytest.ini tox.ini conftest.py karma.conf.* firebase.json; do
  for m in $f; do [ -e "$m" ] && { echo "  - $m"; found=1; }; done
done
[ $found -eq 0 ] && echo "  (ninguna)"
echo "== Carpetas/archivos de pruebas"
find . -maxdepth 3 \( -name node_modules -o -name .git -o -name dist \) -prune -o \( -type d \( -name tests -o -name test -o -name __tests__ -o -name e2e -o -name cypress \) -print \) 2>/dev/null | sed 's/^/  - /'
n=$(find . \( -name node_modules -o -name .git -o -name dist \) -prune -o -type f \( -name '*.test.*' -o -name '*.spec.*' -o -name 'test_*.py' -o -name '*_test.go' \) -print 2>/dev/null | wc -l)
echo "  archivos *.test/*.spec/test_*: $n"
if [ -f package.json ] && command -v node >/dev/null 2>&1; then
  echo "== package.json"
  node -e 'const p=require("./package.json");const s=p.scripts||{};
  console.log("  scripts de calidad:");for(const [k,v] of Object.entries(s))if(/test|lint|type|check|e2e|build/i.test(k))console.log("    "+k+": "+v);
  const d=Object.assign({},p.dependencies,p.devDependencies);
  const known=["@playwright/test","playwright","vitest","jest","mocha","cypress","@testing-library/react","supertest","@firebase/rules-unit-testing","firebase-tools","tsx","typescript","eslint","prettier","msw"];
  console.log("  herramientas en dependencias:");const f=known.filter(k=>d[k]);console.log(f.length?f.map(k=>"    "+k+" "+d[k]).join("\n"):"    (ninguna de las habituales)");'
fi
echo "== Integración continua"
ls .github/workflows 2>/dev/null | sed 's/^/  - .github\/workflows\//' ; [ -e .gitlab-ci.yml ] && echo "  - .gitlab-ci.yml"; [ -d .github/workflows ] || echo "  (sin .github/workflows)"
echo "== Herramientas en este entorno (¿disponibles?)"
for c in node npm npx bun python3 pytest go; do command -v $c >/dev/null 2>&1 && echo "  ✔ $c $($c --version 2>/dev/null | head -1)" || echo "  ✘ $c"; done
if command -v node >/dev/null 2>&1; then node -e 'try{require("playwright");console.log("  ✔ módulo playwright resoluble")}catch(e){console.log("  ✘ módulo playwright no resoluble desde aquí")}' 2>/dev/null; fi
[ -d node_modules ] && echo "  ✔ node_modules presente" || echo "  ✘ node_modules ausente (dependencias no instaladas: no se instalan sin permiso)"
echo "== Nota: esta detección no ejecuta nada. Ejecutar pruebas requiere confirmar entorno de pruebas y datos sintéticos."
