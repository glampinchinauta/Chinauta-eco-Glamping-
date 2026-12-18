# Gestión de secretos
- Secretos solo en variables de entorno del entorno de ejecución o en un gestor de secretos; nunca en el repo, README, issues, capturas ni informes.
- `.env*` en `.gitignore`; solo se versiona `.env.example` con **valores ficticios**.
- Si un secreto llegó a Git (aunque se haya borrado después): **rotar/revocar**, luego limpiar el historial si procede. Considerarlo comprometido.
- Claves distintas por entorno (desarrollo/pruebas/producción) y con **mínimos privilegios**; restringir claves de API por origen/IP/servicio donde el proveedor lo permita.
- Claves **públicas por diseño** (p. ej. identificadores del SDK web de Firebase) no son secretos, pero deben restringirse en la consola del proveedor y protegerse con reglas y App Check.
- Cuentas de servicio: no commitear el JSON; usar identidad del entorno cuando exista.
- Rotación periódica y tras salida de personas con acceso.
- En informes: «clave de tipo X en archivo:línea, rotar», sin el valor ni fragmentos.
