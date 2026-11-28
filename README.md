# Agora Campus

Plataforma SaaS multi-tenant para la gestión integral de **Centros de Estudiantes universitarios (CEE)** — evolución y re-arquitectura individual enfocada en seguridad, auditabilidad, tiempo real y escalabilidad operativa.

## Arquitectura General

```mermaid
flowchart LR
  Web["apps/web\nReact + Vite + Tailwind + shadcn/ui"] -->|REST + Cookies HttpOnly / Socket.IO| Api["apps/api\nNestJS + Prisma + BullMQ + Pino"]
  Shared["packages/shared\nZod + Tipos compartidos"] --> Web
  Shared --> Api
  Api --> Pg[("PostgreSQL 16\nShared DB + organizationId")]
  Api --> Redis[("Redis 7\nBullMQ + Pub/Sub")]
  Api --> S3[("MinIO / S3\nActas PDF + Documentos")]
  Api --> Smtp["Mailpit / SMTP\nNotificaciones en lote"]
```

## Stack Tecnológico

| Capa                               | Tecnologías                                                                                                     |
| :--------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                       | `pnpm` workspaces + TypeScript `strict` + ESLint 9 + Prettier                                                   |
| **Backend (`apps/api`)**           | NestJS 11, Prisma 6, PostgreSQL 16, BullMQ/Redis 7, Socket.IO, Swagger/OpenAPI, Pino, Helmet, Throttler         |
| **Frontend (`apps/web`)**          | React 19, Vite 6, Tailwind CSS v4, shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, Socket.IO Client |
| **Compartido (`packages/shared`)** | Esquemas Zod, enums de roles (`ORG_ADMIN`, `VOCALIA`, `STUDENT`) y contratos API (`ESM` + `CJS`)                |
| **Infraestructura Local**          | Docker Compose: PostgreSQL 16, Redis 7, MinIO (S3) y Mailpit (SMTP)                                             |
| **CI/CD**                          | GitHub Actions (`build`, `prisma validate`, `lint`, `typecheck`, `test`)                                        |

## Estructura del Monorepo

```text
agora-campus/
├── .github/workflows/ci.yml   # Pipeline de verificación continua
├── apps/
│   ├── api/                   # Backend NestJS + Prisma + Swagger
│   └── web/                   # Frontend React + Vite + Tailwind + shadcn/ui
├── packages/
│   └── shared/                # Contratos Zod y tipos compartidos (@agora/shared)
├── docs/
│   └── adr/                   # Architecture Decision Records
├── docker-compose.yml         # PostgreSQL 16, Redis 7, MinIO, Mailpit
├── .env.example               # Variables de entorno documentadas
└── package.json               # Scripts del monorepo
```

## Inicio Rápido Local

### Requisitos

- **Node.js** >= 22
- **pnpm** >= 10 (recomendado `12.x`)
- **Docker** y **Docker Compose**

### 1. Configurar variables de entorno

```bash
cp .env.example .env
```

_(En Windows PowerShell: `Copy-Item .env.example .env`)_

### 2. Levantar infraestructura local

```bash
pnpm infra:up
```

Servicios disponibles tras levantar `docker-compose.yml`:

| Servicio                     | Endpoint / Puerto                          | Uso                                      |
| :--------------------------- | :----------------------------------------- | :--------------------------------------- |
| **Frontend (`apps/web`)**    | `http://localhost:5173`                    | Aplicación web                           |
| **Backend API (`apps/api`)** | `http://localhost:3000/api/v1`             | API REST                                 |
| **Swagger / OpenAPI**        | `http://localhost:3000/api/docs`           | Documentación interactiva                |
| **Healthcheck Readiness**    | `http://localhost:3000/api/v1/health`      | Estado de PostgreSQL y Redis             |
| **PostgreSQL 16**            | `localhost:5432`                           | Base de datos principal                  |
| **Redis 7**                  | `localhost:6379`                           | Colas BullMQ y pub/sub                   |
| **MinIO API / Console**      | `localhost:9000` / `http://localhost:9001` | Almacenamiento S3 local (`agora-campus`) |
| **Mailpit UI / SMTP**        | `http://localhost:8025` / `localhost:1025` | Correos de prueba                        |

### 3. Instalar dependencias, migrar BD y cargar seed Demo

```bash
pnpm install
pnpm --filter @agora/shared build
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

El seed es idempotente y crea 2 Centros de Estudiantes (`cee-inf-uach` y `cee-med-usur`), 6 carreras y 6 cuentas Demo (contraseña común: `AgoraDemo2026!`):

| Rol           | Correo                        | Organización           |
| :------------ | :---------------------------- | :--------------------- |
| `SUPER_ADMIN` | `superadmin@agoracampus.dev`  | Plataforma global      |
| `ORG_ADMIN`   | `presidencia@alumnos.uach.cl` | CEE Informática — UACh |
| `VOCALIA`     | `vocalia@alumnos.uach.cl`     | CEE Informática — UACh |
| `STUDENT`     | `estudiante@alumnos.uach.cl`  | CEE Informática — UACh |
| `ORG_ADMIN`   | `directiva@med.usur.edu`      | CEE Medicina — USur    |
| `STUDENT`     | `alumno@med.usur.edu`         | CEE Medicina — USur    |

### 4. Ejecutar entorno de desarrollo

```bash
pnpm dev
```

## Scripts Principales

| Comando                             | Descripción                                                                 |
| :---------------------------------- | :-------------------------------------------------------------------------- |
| `pnpm dev`                          | Compila `@agora/shared` en modo watch y levanta API + Web                   |
| `pnpm build`                        | Compila `shared`, `api` y `web`                                             |
| `pnpm typecheck`                    | Verificación estática TypeScript en todos los paquetes                      |
| `pnpm lint`                         | Ejecuta ESLint en todo el monorepo                                          |
| `pnpm test`                         | Ejecuta pruebas unitarias y de componentes en `api` (Jest) y `web` (Vitest) |
| `pnpm test:e2e`                     | Ejecuta pruebas E2E HTTP de la API contra PostgreSQL y Redis reales         |
| `pnpm db:generate`                  | Genera `@prisma/client` desde `apps/api/prisma/schema.prisma`               |
| `pnpm db:validate`                  | Valida sintaxis y consistencia del esquema Prisma                           |
| `pnpm db:deploy`                    | Aplica migraciones SQL pendientes en PostgreSQL                             |
| `pnpm db:seed`                      | Carga 2 CEE, carreras y usuarios Demo de forma idempotente                  |
| `pnpm infra:up` / `pnpm infra:down` | Inicia o detiene los contenedores Docker locales                            |

## Roadmap por Hitos

- **Hito 0 (Completado):** Estructura base del monorepo, Docker Compose, `@agora/shared`, esqueleto NestJS + Prisma + Swagger + Healthcheck, React + Vite + Tailwind + shadcn/ui, ADRs y CI.
- **Hito 1 (Completado):** Auth (Access JWT + Refresh Token rotativo en cookie `HttpOnly` con detección de reuso), multi-tenancy (`TenantGuard`), RBAC (`RolesGuard`), gestión de organizaciones/carreras/miembros, migración inicial y seed con 2 CEE + botones de acceso rápido Demo.
- **Hito 2 (Completado):** Votaciones con voto secreto auditable (`VotingReceipt` separado de `Ballot` en transacción atómica), cierre automático con delayed jobs BullMQ y actas PDF con hash SHA-256 en S3/MinIO.
- **Hito 3 (Completado):** Asambleas y asistencia mediante QR dinámico rotativo (HMAC-SHA256) y quórum en tiempo real vía Socket.IO.
- **Hito 4 (Completado):** Actividades con cupos (`SELECT ... FOR UPDATE`), gestión documental (S3/MinIO + Sharp + validación binaria + presigned URLs), feedback anónimo real, `AuditLog` transversal y envío de correos en lote vía BullMQ y Mailpit.
- **Hito 5 (Completado):** Dashboard analítico con Recharts, pruebas E2E (`supertest`) + componentes React (`@testing-library/react`), CI con Postgres/Redis reales, Dockerfiles multi-stage, ADR-0006 y guía de despliegue productivo.

## Decisiones de Arquitectura y Despliegue

- Índice de ADRs: [docs/adr/README.md](./docs/adr/README.md)
- Guía de despliegue a producción: [docs/DEPLOY.md](./docs/DEPLOY.md)
