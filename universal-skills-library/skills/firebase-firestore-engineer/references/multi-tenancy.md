# Multi-tenancy (varios negocios/clientes en un mismo proyecto)
Opciones:
1. **Un proyecto Firebase por tenant**: máximo aislamiento, más operación y costo. Para clientes con requisitos legales estrictos.
2. **Un proyecto, `tenantId` en cada documento** (o en la ruta `/tenants/{tid}/...`): equilibrio habitual.
3. **Identity Platform multi-tenant** para aislar usuarios por tenant (verificar disponibilidad y precios vigentes).
Reglas obligatorias en 2:
- `tenantId` viaja en el **token** (custom claim) o se deriva de membresía verificada, no de un campo enviado por el cliente.
- Cada regla compara `resource.data.tenantId == request.auth.token.tenantId` (o la ruta `/tenants/{tid}`).
- Índices y consultas siempre filtran por tenant.
- Nunca consultas «globales» desde el cliente.
- Pruebas explícitas de **fuga entre tenants** (usuario A no lee ni escribe datos de B).
Entre **proyectos propios distintos** (marcas diferentes): proyectos Firebase separados salvo razón fuerte para compartir.
