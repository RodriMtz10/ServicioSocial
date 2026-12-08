# Política de seguridad

## Reportar una vulnerabilidad

Si encuentras una falla de seguridad, **no abras un issue público**. Avisa de forma privada al responsable del
proyecto (usa la pestaña *Security → Report a vulnerability* de este repositorio en GitHub) con una descripción,
los pasos para reproducirla y el impacto que crees que tiene.

## Qué incluye la revisión

- Contraseñas con bcrypt, sesiones firmadas y bloqueo temporal tras 5 intentos fallidos de inicio de sesión.
- Autorización en cada ruta de la API, con permisos leídos de la base de datos.
- Protección contra CSRF, cabeceras de seguridad (CSP, HSTS, X-Frame-Options) y límites de peticiones.
- Archivos de evidencia validados por tipo real, con límite de tamaño y nombre aleatorio.

## Buenas prácticas para quien lo despliega

- Nunca subas el archivo `.env` ni claves (Neon, Brevo, `NEXTAUTH_SECRET`, `CRON_SECRET`) al repositorio.
- Usa un `NEXTAUTH_SECRET` largo y aleatorio (`openssl rand -base64 32`).
- Publica la aplicación solo detrás de HTTPS y de un proxy de confianza.
- Haz respaldos periódicos (`npm run respaldo`) y prueba que se pueden restaurar.
