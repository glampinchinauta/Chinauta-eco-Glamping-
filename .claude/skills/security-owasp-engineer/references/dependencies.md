# Dependencias y cadena de suministro
- Detecta el gestor y el lockfile; sin lockfile no hay builds reproducibles: recomiéndalo.
- Auditoría: `npm audit` (requiere lockfile de npm), `bun audit`/equivalente del gestor, `pip-audit`, `osv-scanner`. **Comprueba cuáles existen** en el entorno; no instales sin permiso. Si ninguna está disponible, dilo: «no verificado».
- Triage: prioriza vulnerabilidades alcanzables en producción (no solo dev), con explotación conocida y sin parche disponible → plan de mitigación.
- Actualizaciones: pequeñas, con pruebas; evita saltos mayores sin revisar el changelog.
- Revisa dependencias nuevas: mantenimiento, descargas, dueño, scripts de instalación; evita paquetes con nombres sospechosos (typosquatting).
- Fija versiones en CI; revisa acciones de CI de terceros y permisos del token de CI.
- Genera un SBOM si el cliente lo exige.
