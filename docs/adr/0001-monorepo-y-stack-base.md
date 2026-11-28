# ADR-0001: Monorepo pnpm, Stack Base y Multi-Tenancy Nivel 3

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

**Agora Campus** es la re-arquitectura individual de un proyecto académico previo hacia una plataforma SaaS multi-tenant para la gestión de Centros de Estudiantes universitarios (CEE). Debe soportar múltiples organizaciones con branding, dominios permitidos, tipos de identificador estudiantil configurables, votaciones secretas auditables, asambleas en tiempo real y gestión documental.

## Decisión

1. **Estructura de monorepo con pnpm workspaces:**
   - `apps/api`: Backend en NestJS + TypeScript (`strict`) + Prisma + PostgreSQL 16 + BullMQ/Redis + Socket.IO + Swagger/OpenAPI + Pino + Helmet + Throttler.
   - `apps/web`: Frontend en React + Vite + TypeScript (`strict`) + Tailwind CSS v4 + shadcn/ui + TanStack Query + React Hook Form + Zod + Recharts + Socket.IO Client.
   - `packages/shared`: Tipos, enums y esquemas Zod compartidos entre API y Web, compilados en formato dual (`ESM` + `CJS` + `.d.ts`) vía `tsup`.
   - `docs/adr`: Registro formal de decisiones de arquitectura.

2. **Infraestructura local reproducible (`docker-compose.yml`):**
   - PostgreSQL 16, Redis 7, MinIO (almacenamiento S3 compatible con inicialización automática de bucket) y Mailpit (SMTP de pruebas).

3. **Estrategia Multi-Tenant (Shared DB + Shared Schema):**
   - Aislamiento lógico mediante `organizationId` obligatorio en entidades por tenant (`Career`, `Membership`, y futuros módulos de negocio).
   - Modelo `Organization` con `allowedDomains`, `identifierType` (`RUT`, `DNI`, `MATRICULA`, `CUSTOM`), `identifierLabel` y branding (`primaryColor`, `secondaryColor`, `logoUrl`).
   - Roles por organización en `Membership` (`ORG_ADMIN`, `VOCALIA`, `STUDENT`) complementados por `User.isSuperAdmin`.

## Consecuencias

### Positivas

- Contratos de validación únicos en `packages/shared` evitan divergencia entre frontend y backend.
- Menor costo operativo y migraciones centralizadas frente a esquemas o bases por tenant.
- Entorno local completo levantable con un solo comando (`docker compose up -d`).

### Negativas / Riesgos

- Riesgo de fuga de datos entre organizaciones si una consulta omite el filtro por `organizationId`. Se mitigará en el Hito 1 mediante guards, interceptors/contexto de tenant y tests de aislamiento.

## Alternativas consideradas

1. **Base de datos por tenant (Database-per-tenant):** Descartada por complejidad de migraciones y sobrecosto de conexiones para un SaaS con decenas/cientos de CEE.
2. **Turborepo o Nx desde Hito 0:** Descartados por ahora; `pnpm` workspaces cubre filtros, paralelismo y ejecución topológica con menor complejidad inicial.
