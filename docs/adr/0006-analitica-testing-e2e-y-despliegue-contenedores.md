# ADR-0006: Analítica con Recharts, Pruebas E2E/Componentes y Despliegue en Contenedores

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

Con los módulos centrales operativos (Multi-tenancy, Auth, Votaciones secretas, Asambleas QR/Socket.IO, Actividades, Documentos S3/Sharp, Feedback anónimo, AuditLog y Mail BullMQ), el último hito requiere:

1. Exponer visibilidad analítica por organización (`organizationId`) para las directivas CEE.
2. Validar de punta a punta las fronteras HTTP reales (aislamiento multi-tenant, RBAC, cookies `HttpOnly`, anonimato de feedback, cupos y auditoría) además de pruebas de componentes UI.
3. Preparar artefactos reproducibles de despliegue en producción y un pipeline de CI con servicios reales.

## Decisiones

1. **Endpoint agregado único (`GET /api/v1/organizations/:organizationId/analytics`):**
   - `AnalyticsService` ejecuta consultas paralelas (`Promise.all`) estrictamente acotadas por `organizationId` usando `groupBy` y `_count` de Prisma para evitar transferencias innecesarias de filas.
   - Contrato tipado y validado mediante `organizationAnalyticsSchema` en `@agora/shared`.
   - Todas las métricas calculadas (`participationPct`, `quorumRequiredCount`, `quorumReachedRatePct`, `occupancyPct`) protegen divisiones por cero cuando un CEE recién creado tiene 0 miembros o 0 registros.

2. **Dashboard visual con Recharts (`AnalyticsCharts.tsx`):**
   - `recharts` se empaqueta en un chunk separado (`vendor-charts` en Vite `manualChunks`) para no penalizar la carga inicial de rutas públicas o de autenticación.
   - Se muestran 6 tarjetas KPI y 4 visualizaciones interactivas (participación en votaciones, quórum en asambleas, distribución por carrera y feedback por categoría/estado) respetando los colores de branding del tenant activo.

3. **Estrategia de testing multicapa:**
   - **Unitario (`apps/api` Jest + `apps/web` Vitest):** cobertura sobre servicios de dominio, validación `env.schema`, crypto/HMAC, generación PDF y componentes React (`AnalyticsCharts`, `LoginPage`) con `jsdom` + Testing Library.
   - **E2E HTTP (`apps/api/test/app.e2e-spec.ts`):** prueba la aplicación NestJS real (`ValidationPipe`, `cookieParser`, guards, PostgreSQL 16 y Redis 7) incluyendo aislamiento cross-tenant, RBAC, rotación de refresh cookies, feedback anónimo + auditoría y cupos de actividades.
   - **CI (`e2e` job en GitHub Actions):** levanta contenedores `postgres:16-alpine` y `redis:7-alpine`, aplica migraciones + seed y ejecuta `pnpm test:e2e`.

4. **Empaquetado Docker multi-stage y guía de despliegue (`docs/DEPLOY.md`):**
   - `apps/api/Dockerfile`: imagen `node:22-alpine` no-root (`USER node`), ejecución automática de `prisma migrate deploy` al arranque y `HEALTHCHECK` sobre `/api/v1/health`.
   - `apps/web/Dockerfile`: build estático con Vite y servicio sobre `nginx:1.27-alpine` con fallback SPA y cabeceras de seguridad.
   - Validación estricta de secretos de producción en `env.schema.ts` (`COOKIE_SECURE=true`, `DEMO_MODE=false`, prohibición de secretos de desarrollo).

## Consecuencias

- **Positivas:** el proyecto queda verificable de forma automatizada tanto en lógica aislada como en integración HTTP/BD/Redis y listo para desplegarse en PaaS o Docker Compose de producción.
- **Compromisos:** los gráficos analíticos reflejan lecturas puntuales bajo demanda (cache TanStack Query), por lo que en tenants con volúmenes muy altos a futuro convendrá añadir materialización o caché en Redis.
