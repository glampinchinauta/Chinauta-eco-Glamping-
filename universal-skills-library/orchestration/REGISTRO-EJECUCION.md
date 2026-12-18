# Registro de ejecución y auditoría

## Formato
JSON Lines, una entrada por acción (`schemas/exec-log.schema.json`). Campos: `seq, ts (UTC), run_id, project, actor, action, level, target, authorization, result, evidence{command,exit_code}, notes, prev_hash, hash`.

## Garantías implementadas (`scripts/execlog.py`, probadas)
- **Cadena de hashes**: `hash = SHA-256(entrada + prev_hash)`. Cualquier edición, borrado o reordenamiento se detecta con `verify`.
- **Redacción de secretos** antes de escribir (claves, tokens, JWT, credenciales en URL, asignaciones tipo `password=`).
- **Un registro = un proyecto**: mezclar proyectos se rechaza.
- **Autorización obligatoria** en acciones L3/L4 con resultado `ok`.
- Un registro alterado **no admite nuevas entradas**.

## Uso
```
python3 -I scripts/execlog.py append --log <ruta>/run.jsonl --run R1 --project <slug> --actor qa-testing-engineer \
   --action "detectar stack" --level L0 --target package.json --result ok --cmd "bash detect-test-stack.sh" --exit 0
python3 -I scripts/execlog.py verify --log <ruta>/run.jsonl
```
## Dónde guardar
Fuera del código fuente del proyecto o en una carpeta ignorada por Git (los registros pueden revelar rutas y decisiones). No se commitean por defecto.

## Auditoría periódica
1. `verify` de cada registro. 2. Revisar entradas `blocked` (¿qué se pidió y por qué?). 3. Comparar L3/L4 `ok` contra autorizaciones guardadas. 4. Buscar acciones sin evidencia.

## Límite
Es una **bitácora de cooperación**: registra lo que el orquestador o el agente anota. No intercepta herramientas por sí misma ni es infalsificable frente a alguien con acceso total al disco (podría reescribir toda la cadena). Para mayor garantía, almacenar el último hash fuera del equipo.
