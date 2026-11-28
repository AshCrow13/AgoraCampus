# ADR-0004: Asambleas con QR Dinámico Rotativo (HMAC-SHA256) y Quórum en Vivo vía Socket.IO

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

El control de asistencia en asambleas estudiantiles suele sufrir dos problemas: suplantación o reenvío de capturas de códigos QR estáticos fuera de sala, y desconocimiento del quórum real en tiempo real tanto en la mesa directiva como entre los asistentes.

## Decisión

1. **Token QR rotativo por ventana temporal firmado con HMAC-SHA256:**
   - Cada `Assembly` almacena un secreto aleatorio por instancia (`qrSecret` de 256 bits).
   - El tiempo se discretiza en slots (`Math.floor(nowMs / (qrRotationSeconds * 1000))`).
   - El endpoint `GET .../qr-token` (exclusivo para `ORG_ADMIN`, `VOCALIA` o `SUPER_ADMIN`) emite `v1.{assemblyId}.{slot}.{sig}` donde `sig = HMAC_SHA256(qrSecret, "${organizationId}:${assemblyId}:${slot}")`.
   - En `POST .../check-in`, se acepta únicamente el slot actual o el inmediatamente anterior (`currentSlot - 1`) para tolerar la latencia entre proyección y escaneo, validando la firma con `crypto.timingSafeEqual`.
   - La restricción única `@@unique([assemblyId, membershipId])` en `assembly_attendances` garantiza un único registro por miembro.

2. **Quórum en tiempo real con Socket.IO autenticado y aislado por tenant:**
   - `AssembliesGateway` (`/assemblies`) exige Access JWT válido en `handshake.auth.token` durante `handleConnection`.
   - El evento `assembly:join` verifica en PostgreSQL la pertenencia del usuario a `organizationId` antes de unir el socket al room `org:{organizationId}:assembly:{assemblyId}`.
   - Tras cada `checkIn`, `open` o `close`, el servidor emite `quorum:updated` exclusivamente al room de esa asamblea.

## Consecuencias

### Positivas

- Un QR capturado caduca automáticamente tras 1 ventana de rotación (por defecto 30–60s) y no es reutilizable en otra asamblea ni organización.
- Actualización instantánea del medidor de quórum sin polling agresivo.

### Negativas / Riesgos

- Si se escala horizontalmente `apps/api` a múltiples réplicas en el futuro, será necesario conectar `@socket.io/redis-adapter` sobre Redis 7 para sincronizar rooms entre instancias.
