# Sistema de permisos y autorizaciones

## Niveles
| Nivel | Qué permite | Ejemplos | Autorización |
|---|---|---|---|
| **L0** | Solo lectura | leer, buscar, analizar, escanear | No requiere |
| **L1** | Crear archivos **nuevos** en una ruta aislada | informes, tests nuevos, Skills nuevas | Implícita si está dentro del alcance acordado |
| **L2** | Modificar archivos existentes del proyecto | editar código, reglas, configuración | Plan aprobado + copia de seguridad verificable |
| **L3** | Efectos fuera del árbol de trabajo | instalar dependencias, `git push`, enviar mensajes, crear recursos | **Explícita por acción** |
| **L4** | Irreversible, producción o dinero | desplegar, cambios en Firebase real, pagos, borrado, rotar claves, reescribir historial | **Explícita, por acción, con alcance escrito** |

## Reglas
1. **La autorización no se hereda**: aprobar algo una vez no autoriza repetirlo ni acciones parecidas; caduca al terminar la tarea.
2. Se pide con la **acción exacta y el objetivo** («¿Puedo ejecutar `npm install` en el proyecto X?»), nunca en abstracto.
3. En duda sobre el nivel, se aplica el **más alto**.
4. L2 sobre archivos existentes: primero copia de seguridad con hashes (`sha256sum`) y verificación posterior.
5. L3/L4 sin autorización → `result: blocked` en el registro; jamás se ejecutan «por si acaso».
6. Datos reales de clientes y credenciales de producción: **fuera de alcance** de las pruebas.
7. Los secretos no se piden por chat ni se copian a ningún documento o registro.

## Matriz agente × nivel (máximo)
| Agente | L0 | L1 | L2 | L3 | L4 |
|---|---|---|---|---|---|
| Orquestador | ✔ | ✔ (su registro) | ✘ | ✘ | ✘ |
| Arquitecto | ✔ | ✔ | con plan aprobado | con autorización | ✘ |
| Datos | ✔ | ✔ (informes) | con autorización | ✘ | ✘ |
| QA | ✔ | ✔ (tests) | con autorización | con autorización (p. ej. instalar) | ✘ |
| Seguridad | ✔ | ✔ (informes) | ✘ (propone diffs) | ✘ | ✘ |
| Verificador | ✔ | ✘ | ✘ | ✘ | ✘ |
Nadie tiene L4 permanente: cada acción L4 la ejecuta el usuario o se autoriza individualmente.

## Aplicación técnica
- `route.py` detecta intención L3/L4 en la petición (`authorization_triggers`) y avisa.
- `execlog.py` **rechaza** registrar una acción L3/L4 con resultado `ok` sin `ref/by/scope` de autorización.
- La restricción real de herramientas la ejerce el modo de permisos y las reglas de Claude Code (verificar en la documentación vigente); esta política no sustituye esas barreras.
