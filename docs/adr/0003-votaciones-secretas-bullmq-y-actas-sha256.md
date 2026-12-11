# ADR-0003: Votaciones Secretas Auditables, Delayed Jobs BullMQ y Actas PDF con SHA-256

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

Los Centros de Estudiantes universitarios requieren procesos electorales digitales donde:

1. Se pueda verificar si un miembro habilitado votó (evitando doble voto y permitiendo comprobante auditable).
2. Sea imposible reconstruir qué opción eligió una persona específica (secreto del voto).
3. El cierre ocurra puntualmente en la fecha programada aunque no haya un administrador conectado.
4. El resultado quede respaldado en un documento inmutable verificable por cualquier integrante.

## Decisión

1. **Separación relacional y temporal entre `VotingReceipt` y `Ballot`:**
   - Al votar, en una única transacción PostgreSQL (`prisma.$transaction`), se verifica la ventana electoral, la pertenencia de `optionId` al `electionId` + `organizationId`, y la ausencia de voto previo (`@@unique([electionId, membershipId])`).
   - Se inserta `VotingReceipt` (con `membershipId` y `receiptCode` único `AG-XXXX-XXXX-XXXX`) y se inserta `Ballot` únicamente con `{ id: uuid(), organizationId, electionId, optionId }`, **sin** `userId`, `membershipId`, `receiptId` ni timestamp de emisión. El uso de UUIDv4 aleatorio (`@default(uuid())`) en lugar de `cuid()` evita que la clave primaria filtre orden temporal por prefijo de timestamp.

2. **Cierre automático mediante BullMQ Delayed Jobs:**
   - Al abrir una elección (`POST .../open`), se calcula `delay = max(0, endsAt - now)` y se encola el job `close-election` en la cola Redis `elections` con `jobId: close-election-${electionId}`.
   - El worker `ElectionCloseProcessor` ejecuta `closeElection(..., 'AUTO_JOB')` de forma idempotente. Si un `ORG_ADMIN` cierra manualmente antes, se remueve el job pendiente.

3. **Acta Oficial PDF con huella SHA-256 en S3/MinIO:**
   - Al cerrar, `ElectionMinutesService` genera un PDF oficial (`pdfkit`) con metadatos de la elección, cuadratura (`totalReceipts === totalBallots`) y escrutinio por opción.
   - `StorageService` calcula el `SHA-256` del buffer PDF y lo almacena en S3/MinIO (`orgs/{organizationId}/elections/{electionId}/acta.pdf`). El hash queda persistido en `Election.tallySha256` y se expone en el header `X-Content-SHA256` durante la descarga.

## Consecuencias

### Positivas

- Privacidad fuerte del voto combinada con cuadratura auditable (`Receipts == Ballots`) y comprobante verificable.
- Resiliencia ante reinicios de la API gracias a la persistencia de delayed jobs en Redis (`--appendonly yes`).
- Verificación criptográfica independiente del Acta PDF descargada.

### Negativas / Riesgos

- Si Redis perdiera sus datos antes de ejecutar un delayed job, la elección seguiría con `status = OPEN` pasada su `endsAt`; en ese caso `castVote` ya bloquea votos fuera de ventana (`now >= endsAt`) y `ORG_ADMIN` puede ejecutar el cierre manual idempotente.
- **Límites del modelo de amenaza a nivel de infraestructura:** La separación lógica entre `VotingReceipt` y `Ballot` protege contra consultas SQL, logs y correlación por clave primaria, pero un DBA con acceso privilegiado en tiempo real a WAL/logs de PostgreSQL o al orden físico de tuplas (`ctid`) queda fuera del alcance del modelo estándar (requeriría cifrado homomórfico o mixnets).

## Alternativas consideradas

1. **Polling cron cada minuto sobre la tabla `elections`:** Descartado para evitar consultas periódicas innecesarias y lograr cierres exactos con reintentos exponenciales vía BullMQ.
2. **Guardar una columna cifrada con el voto dentro de `VotingReceipt`:** Descartado para no introducir llaves de descifrado en la misma entidad que vincula al votante.
