# Mecanismo de validación de resultados

Todo resultado de un subagente o Skill pasa por `scripts/validate_result.py` antes de aceptarse (contrato en `schemas/result.schema.json`).

## Comprobaciones automáticas (probadas)
1. Campos obligatorios, incluido **`unverified`** (lo no comprobado).
2. Cada afirmación referencia una evidencia existente (comando + exit code).
3. Afirmar éxito («pasan», «compila», «funciona») con `exit_code ≠ 0` → rechazo.
4. `status: ok` con evidencia fallida → rechazo.
5. Hallazgos: el archivo existe **dentro del proyecto** y la línea está en rango.
6. Sin secretos en el resultado (no se imprime el valor).
7. El proyecto del resultado coincide con el proyecto activo.

## Lo que NO valida (revisión humana o independiente)
Que la evidencia sea relevante, que el hallazgo sea correcto, que el arreglo sea bueno, que el código ejecutado sea el adecuado. Es una validación **formal**: impide el éxito sin pruebas, no garantiza calidad.

## Reglas de aceptación
- Aceptar: validación formal OK + `unverified` revisado por el orquestador/usuario.
- Reintentar: resultado rechazado → devolver al agente con el motivo; máximo 2 reintentos, luego escalar al usuario.
- Nunca «arreglar» un resultado para que pase: se corrige el trabajo, no el informe.
