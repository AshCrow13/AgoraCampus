# Agora Campus

**Idioma / Language:** **Español** | [English](README.en.md)

Plataforma SaaS multi-tenant para la gestión integral de **Centros de Estudiantes universitarios (CEE)** — evolución y re-arquitectura individual enfocada en seguridad, auditabilidad, tiempo real y escalabilidad operativa.

## Capacidades Destacadas

- **Multi-tenancy aislado por `organizationId`:** branding configurable, dominios institucionales permitidos y tipos de identificador por organización (`RUT`, `DNI`, `MATRICULA`) con RBAC (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`).
- **Voto secreto auditable + Actas PDF `SHA-256`:** separación transaccional entre `VotingReceipt` y `Ballot` (UUIDv4 sin enlaces de identidad ni timestamp), cierre programado vía `BullMQ` y actas oficiales PDF verificables con huella `SHA-256` almacenadas en S3/MinIO.
- **Asambleas con QR rotativo `HMAC-SHA256` y quórum en vivo:** tokens temporales con ventana deslizante, validación `timingSafeEqual` y actualización instantánea de quórum vía `Socket.IO` autenticado por tenant.
- **Repositorio documental, feedback anónimo y correos en lote:** validación por _magic bytes_, miniaturas WebP con `Sharp`, buzón de feedback anónimo real con código de seguimiento, bitácora de auditoría y difusión masiva asíncrona con `BullMQ` + `Nodemailer`.
- **Analítica operativa:** KPIs y gráficos interactivos (`Recharts`) de participación electoral, quórum, padrón por carrera, feedback y ocupación de actividades.

## Demo y Recorrido Visual

> **Demo local rápido:** levanta la infraestructura base con Docker Compose (`docker compose up -d`, que inicia PostgreSQL, Redis, MinIO y Mailpit), ejecuta migraciones/seed e inicia `api` + `web` con `pnpm dev` (o despliega el stack completo en contenedores con `docker-compose.prod.yml`) para acceder con **6 cuentas precargadas** por rol (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`). _(Al desplegar en un entorno showcase público, reemplaza esta línea con la URL pública y habilita `DEMO_MODE=true` + `ALLOW_SHOWCASE_DEMO=true`.)_

|            Dashboard Analítico Multi-Tenant            |              Escrutinio y Verificación de Voto               |                 Asamblea con QR Dinámico y Quórum                 |
| :----------------------------------------------------: | :----------------------------------------------------------: | :---------------------------------------------------------------: |
| ![Dashboard Analítico](docs/screenshots/dashboard.png) | ![Escrutinio y Voto Secreto](docs/screenshots/elections.png) | ![Asamblea QR Dinámico y Quórum](docs/screenshots/assemblies.png) |

## Arquitectura General

```mermaid
flowchart LR
  Web["apps/web\nReact + Vite + Tailwind + shadcn/ui"] -->|REST + Cookies HttpOnly / Socket.IO| Api["apps/api\nNestJS + Prisma + BullMQ + Pino"]
  Shared["packages/shared\nZod + Tipos compartidos"] --> Web
  Shared --> Api
  Api --> Pg[("PostgreSQL 16\nShared DB + organizationId")]
  Api --> Redis[("Redis 7\nColas BullMQ")]
  Api --> S3[("MinIO / S3\nActas PDF + Documentos")]
  Api --> Smtp["Mailpit / SMTP\nNotificaciones en lote"]
```

## Stack Tecnológico

| Capa                               | Tecnologías                                                                                                     |
| :--------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                       | `pnpm` workspaces + TypeScript `strict` + ESLint 9 + Prettier                                                   |
| **Backend (`apps/api`)**           | NestJS 11, Prisma 6, PostgreSQL 16, BullMQ/Redis 7, Socket.IO, Swagger/OpenAPI, Pino, Helmet, Throttler         |
| **Frontend (`apps/web`)**          | React 19, Vite 6, Tailwind CSS v4, shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, Socket.IO Client |
| **Compartido (`packages/shared`)** | Esquemas Zod, enums de roles (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`) y contratos API (`ESM` + `CJS`) |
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

| Servicio                     | Endpoint / Puerto                          | Uso                                                              |
| :--------------------------- | :----------------------------------------- | :--------------------------------------------------------------- |
| **Frontend (`apps/web`)**    | `http://localhost:5173`                    | Aplicación web                                                   |
| **Backend API (`apps/api`)** | `http://localhost:3000/api/v1`             | API REST                                                         |
| **Swagger / OpenAPI**        | `http://localhost:3000/api/docs`           | Documentación interactiva                                        |
| **Healthcheck Readiness**    | `http://localhost:3000/api/v1/health`      | Estado de PostgreSQL y Redis                                     |
| **PostgreSQL 16**            | `localhost:5432`                           | Base de datos principal                                          |
| **Redis 7**                  | `localhost:6379`                           | Colas BullMQ (cierre automático de elecciones y correos en lote) |
| **MinIO API / Console**      | `localhost:9000` / `http://localhost:9001` | Almacenamiento S3 local (`agora-campus`)                         |
| **Mailpit UI / SMTP**        | `http://localhost:8025` / `localhost:1025` | Correos de prueba                                                |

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

## Decisiones Técnicas y Arquitectura (ADRs)

Las decisiones arquitectónicas principales están documentadas en [`docs/adr/`](./docs/adr/README.md):

| ADR                                                                                  | Decisión                                                                                    |
| :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| [ADR-0001](./docs/adr/0001-monorepo-y-stack-base.md)                                 | Monorepo `pnpm`, stack base y multi-tenancy Nivel 3 (`organizationId`)                      |
| [ADR-0002](./docs/adr/0002-autenticacion-jwt-refresh-y-rbac-multitenant.md)          | Access JWT en memoria, Refresh Token rotativo (`HMAC-SHA256` en cookie `HttpOnly`) y RBAC   |
| [ADR-0003](./docs/adr/0003-votaciones-secretas-bullmq-y-actas-sha256.md)             | Votaciones secretas atómicas (`Ballot` UUIDv4), delayed jobs `BullMQ` y actas PDF `SHA-256` |
| [ADR-0004](./docs/adr/0004-asambleas-qr-hmac-y-quorum-socketio.md)                   | Asambleas con QR dinámico `HMAC-SHA256` y quórum en vivo vía `Socket.IO`                    |
| [ADR-0005](./docs/adr/0005-documentos-sharp-feedback-anonimo-audit-y-mail-bullmq.md) | Documentos S3 + `Sharp`, feedback anónimo real, `AuditLog` y correos en lote `BullMQ`       |
| [ADR-0006](./docs/adr/0006-analitica-testing-e2e-y-despliegue-contenedores.md)       | Analítica con `Recharts`, pruebas E2E/componentes y despliegue en contenedores              |

## Licencia

Distribuido bajo la licencia MIT. Ver [LICENSE](./LICENSE) para más detalles.
