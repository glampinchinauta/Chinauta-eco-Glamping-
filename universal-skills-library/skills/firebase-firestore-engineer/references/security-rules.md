# Reglas de seguridad de Firestore
## Patrones seguros
- Denegar por defecto: nada permitido salvo lo declarado.
- Autorización por **propiedad** (`resource.data.ownerUid == request.auth.uid`) o por **rol** (custom claim) verificada en servidor/rules, nunca por un campo editable por el cliente.
- Separar `read` en `get` y `list`; separar `write` en `create`, `update`, `delete`.
- Validar **forma** de los datos en `create`/`update`: campos permitidos (`keys().hasOnly([...])`), tipos, rangos, y que campos sensibles (rol, precio, estado de pago) no los cambie el cliente.
- En `update`, comparar `request.resource.data` con `resource.data` para impedir cambios en campos inmutables.
## Antipatrones (reportar como críticos o altos)
- `allow read, write: if true;` o `if request.time < timestamp.date(…)` (reglas de prueba olvidadas).
- `match /{document=**}` con permisos amplios.
- `if request.auth != null` como única condición (cualquier usuario autenticado accede a todo).
- Roles leídos de un documento que el propio usuario puede escribir.
- `list` abierto sobre colecciones con datos personales.
- Precios, totales o estado de pago calculados en el cliente y aceptados por las reglas.
## Si la app usa solo Admin SDK desde un servidor
Las reglas pueden estar en `deny all`, lo cual es correcto; entonces la autorización está en el **código del servidor**: audítalo (¿cada endpoint verifica identidad y propiedad?).
## Pruebas
Usa el emulador y `@firebase/rules-unit-testing` si el proyecto lo tiene; cubre «permitido», «denegado» y «cambio de campo prohibido».
