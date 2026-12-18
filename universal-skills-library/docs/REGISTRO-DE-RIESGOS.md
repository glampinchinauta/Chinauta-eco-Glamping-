# REGISTRO DE RIESGOS

| ID | Riesgo | Probabilidad | Impacto | Evidencia | Mitigación |
|---|---|---|---|---|---|
| R1 | Saturación del listado de Skills (88 + 23 + 12 descripciones largas) hace que el modelo elija mal o no vea algunas | Alta | Alto | El listado de la sesión aparece truncado | Descripciones nuevas < 400 caracteres; enrutador en Fase C; no añadir Skills redundantes |
| R2 | Skills Felipe dependen de token y servidor remoto: contenido no auditable | Media | Medio | Stubs de 21-22 líneas que llaman a `run_playbook` | Documentado; no se asume que funcionan; probar con el token real |
| R3 | ~30 Skills de `small-business` sin conector (403 del proxy) | Alta | Medio | Errores `ERR_PROXY_TUNNEL` | Autorizar hosts en el entorno si se quieren usar; no son críticas para tus proyectos |
| R4 | Activación cruzada entre `cto-desarrollo-premium` y `cto-universal` | Media | Medio | Mismo dominio | La nueva evita nombrar proyectos; en Chinauta se aplican ambas y gana la específica |
| R5 | Mezcla de identidades de proyectos | Media | Alto | Skill existente con datos de Chinauta y de «Jesús» dentro de una Skill genérica | Biblioteca sin datos de proyecto; overlays por repo |
| R6 | Skills de Firebase/seguridad que sugieren cambios destructivos (reglas, índices, despliegues) | Media | Alto | — | Las nuevas Skills prohíben desplegar sin autorización explícita y piden diff antes de aplicar |
| R7 | Exposición de secretos en informes de auditoría | Media | Alto | — | Script de escaneo informa archivo:línea y tipo, **nunca el valor**; probado |
| R8 | `playbook-errores-meta` supera 1.024 caracteres: puede ser rechazada por clientes estrictos | Baja | Bajo | Descripción de 1.210 caracteres | Reportado; no modificada (regla de no tocar originales) |
| R9 | `session-start-hook`: `name` distinto de la carpeta | Baja | Bajo | `startup-hook-skill` ≠ `session-start-hook` | Reportado; no modificada |
| R10 | Entorno cloud efímero: archivos nuevos se pierden si no se confirman en Git | Media | Alto | Contenedor reclamable por inactividad | Pedir autorización para commit en la rama de desarrollo |
| R11 | Skills nuevas sin prueba en proyecto real | Alta | Medio | Solo validación estática y pruebas no destructivas de scripts | Estado `borrador`; Fase D |
| R12 | Playwright / Firebase emulador / escáneres de dependencias pueden no existir en el entorno | Media | Medio | No verificados | Las Skills detectan primero y degradan; no instalan nada sin permiso |
