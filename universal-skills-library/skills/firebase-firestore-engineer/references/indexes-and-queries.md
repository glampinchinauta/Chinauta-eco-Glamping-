# Índices y consultas
- Consultas con filtros de igualdad en varios campos funcionan con índices de campo único (combinación automática, con límites); desigualdad/rango + ordenamiento en otro campo requiere índice compuesto.
- Los errores de «The query requires an index» incluyen un enlace con la definición: guárdala en `firestore.indexes.json` (versionado), no solo en la consola.
- Revisa que cada consulta del código tenga índice y que **no sobren índices** (cada uno cuesta escritura y almacenamiento).
- Paginación con cursores (`startAfter`) y `limit`; evita `offset`.
- Evita `collectionGroup` sin necesidad; evita lecturas completas de colección en pantallas de usuario.
- Para búsquedas de texto, Firestore no es motor de búsqueda: valida una alternativa (p. ej. servicio externo) con `cto-universal`.
- Los límites exactos (nº de índices, filtros `in`, `OR`) cambian: **verifícalos en la documentación oficial vigente** antes de afirmarlos.
