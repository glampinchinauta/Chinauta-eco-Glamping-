#!/usr/bin/env bash
# Instantánea de SOLO LECTURA de un proyecto: stack, scripts y estructura.
# Uso: project-snapshot.sh [ruta]   (por defecto el directorio actual)
set -u
ROOT="${1:-.}"
cd "$ROOT" || { echo "Ruta inválida: $ROOT" >&2; exit 2; }
echo "== Proyecto: $(basename "$(pwd)")"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  echo "== Git: rama $(git branch --show-current), $(git status --short | wc -l) cambios sin confirmar"
fi
echo "== Manifiestos detectados"
for f in package.json bun.lock bun.lockb package-lock.json yarn.lock pnpm-lock.yaml tsconfig.json vite.config.* next.config.* \
         requirements.txt pyproject.toml go.mod Cargo.toml composer.json Gemfile pom.xml build.gradle \
         firebase.json .firebaserc firestore.rules firestore.indexes.json vercel.json Dockerfile docker-compose.yml \
         playwright.config.* vitest.config.* jest.config.* CLAUDE.md README.md; do
  for m in $f; do [ -e "$m" ] && echo "  - $m"; done
done
if [ -f package.json ] && command -v node >/dev/null 2>&1; then
  echo "== package.json: scripts"
  node -e 'const p=require("./package.json");console.log(Object.entries(p.scripts||{}).map(([k,v])=>"  "+k+": "+v).join("\n"));
  const d=Object.assign({},p.dependencies,p.devDependencies);console.log("== dependencias clave");
  for(const k of ["react","next","vue","svelte","express","fastify","vite","typescript","firebase","firebase-admin","tailwindcss","playwright","@playwright/test","vitest","jest","stripe","zod"])if(d[k])console.log("  "+k+" "+d[k]);'
fi
echo "== Estructura (2 niveles, sin dependencias ni .git)"
find . -maxdepth 2 -not -path './node_modules*' -not -path './.git*' -not -path './dist*' | sort | head -80
