# ADR-0005: Documentos (S3 + Sharp), Feedback Anónimo Real, AuditLog y Correos en Lote BullMQ

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

El Hito 4 incorpora capacidades de operación cotidiana de un Centro de Estudiantes: publicación de actividades con cupos, repositorio documental con afiches/imágenes y PDFs, buzón de sugerencias/reclamos con garantía real de anonimato, trazabilidad administrativa y envío masivo de comunicados.

## Decisión

1. **Repositorio Documental en S3/MinIO + Sharp + Presigned URLs:**
   - Los archivos se suben vía `multipart/form-data` (máximo 10 MB, lista blanca estricta de MIME types).
   - Para imágenes (`JPEG`, `PNG`, `WEBP`), `sharp` optimiza la imagen principal (máx. 1920px de ancho con auto-rotación EXIF) y genera una miniatura `thumb.webp` (máx. 480px) almacenada en MinIO.
   - Las descargas utilizan URLs prefirmadas de corta duración (`300s`) o descarga autenticada con verificación `X-Content-SHA256`.

2. **Feedback Anónimo Real:**
   - Cuando `isAnonymous === true`, `FeedbackService` persiste `submittedByMembershipId = null` y omite cualquier registro de `actorUserId` en `AuditLog`.
   - El estudiante recibe únicamente un `trackingCode` (`FB-XXXX-XXXX`) que le permite consultar el estado y la respuesta oficial del CEE.

3. **Trazabilidad (`AuditLog`) y Correos en Lote (`BullMQ` + `Nodemailer`):**
   - Las acciones administrativas de actividades, documentos, respuestas a feedback y broadcasts encolan registros en `audit_logs`.
   - Los envíos masivos (`MailBroadcast`) se procesan asíncronamente en la cola BullMQ `mail` por lotes de 10 destinatarios hacia SMTP/Mailpit, con reintentos exponenciales y métricas (`sentCount`, `failedCount`).

## Consecuencias

### Positivas

- Privacidad verificable por diseño en el buzón anónimo (ni siquiera la base de datos conserva relación con el remitente).
- Cargas de imágenes ligeras y descargas directas desde almacenamiento de objetos sin saturar la API.
- Despacho masivo resiliente fuera del ciclo síncrono HTTP.

### Negativas / Riesgos

- Las URLs prefirmadas apuntan a `S3_ENDPOINT`; en despliegues en producción tras dominio público debe configurarse un endpoint S3 accesible para navegadores o proxied.
