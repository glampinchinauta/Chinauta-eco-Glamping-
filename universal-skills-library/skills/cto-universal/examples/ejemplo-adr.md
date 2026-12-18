# ADR-001: Persistencia con Firestore en lugar de SQL
- Estado: aceptada (ejemplo ilustrativo, no corresponde a ningún proyecto real)
## Contexto
Reservas con consultas por fecha y usuario, equipo pequeño, sin DBA, necesidad de tiempo real.
## Decisión
Usar Firestore con reglas de seguridad por rol.
## Alternativas
- PostgreSQL gestionado: más flexible en consultas, más operación.
## Consecuencias
Consultas limitadas por índices; costos por lecturas; requiere modelado cuidadoso.
