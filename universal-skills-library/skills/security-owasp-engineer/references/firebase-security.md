# Seguridad en Firebase
- **Reglas**: denegar por defecto; autorización por propiedad/rol; validar forma de datos; sin `if true`, sin reglas temporales olvidadas. Detalle: `firebase-firestore-engineer`.
- **Cliente vs servidor**: con Admin SDK las reglas no se aplican; la autorización debe estar en el código del servidor. Audita ambos.
- **Storage**: reglas por ruta y propietario; límites de tamaño y tipo de contenido.
- **Auth**: proveedores mínimos, verificación de correo, claims solo desde backend, MFA en admins.
- **App Check**: valorar su activación para limitar abuso desde clientes no legítimos (verificar soporte y costos vigentes).
- **Cloud Functions**: validar auth y entrada dentro de la función; secretos en el gestor; idempotencia en webhooks.
- **Claves de cuenta de servicio**: nunca en el repo; revisar permisos IAM mínimos.
- **Configuración web (`apiKey`, `projectId`…)**: no es secreta, pero su seguridad depende de reglas, restricciones de la clave y App Check.
- **Emuladores** para probar reglas antes de desplegar; no desplegar sin autorización.
