# Agora Campus

**Language / Idioma:** [Español](README.md) | **English**

Multi-tenant SaaS platform for end-to-end management of **university Student Councils (CEE)** — an individual architectural evolution focused on security, auditability, real-time updates, and operational scalability.

## Key Capabilities

- **Isolated multi-tenancy via `organizationId`:** configurable branding, allowed institutional email domains, and organization-specific identifier types (`RUT`, `DNI`, `MATRICULA`) with RBAC (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`).
- **Auditable secret ballot + `SHA-256` PDF acts:** transactional separation between `VotingReceipt` and `Ballot` (UUIDv4 with no identity or timestamp link), scheduled election closing via `BullMQ`, and official PDF acts verifiable with a `SHA-256` digest stored in S3/MinIO.
- **Assemblies with `HMAC-SHA256` rotating QR & live quorum:** sliding-window temporary tokens, `timingSafeEqual` verification, and real-time quorum updates over tenant-authenticated `Socket.IO`.
- **Document repository, anonymous feedback & bulk email:** file validation via _magic bytes_, WebP thumbnails with `Sharp`, genuine anonymous feedback inbox with tracking codes, audit log, and asynchronous mass mailing with `BullMQ` + `Nodemailer`.
- **Operational analytics:** KPIs and interactive charts (`Recharts`) for voter turnout, assembly quorum, membership by degree program, feedback, and activity occupancy.

## Demo & Visual Walkthrough

> **Quick local demo:** start the base infrastructure with Docker Compose (`docker compose up -d`, which launches PostgreSQL, Redis, MinIO, and Mailpit), run migrations/seed, and start `api` + `web` with `pnpm dev` (or run the full containerized stack with `docker-compose.prod.yml`) to sign in with **6 preloaded accounts** across roles (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`). _(When deploying to a public showcase environment, replace this line with the public URL and enable `DEMO_MODE=true` + `ALLOW_SHOWCASE_DEMO=true`.)_

|            Multi-Tenant Analytics Dashboard            |               Tally & Vote Verification                |                    Live QR Assembly & Quorum                     |
| :----------------------------------------------------: | :----------------------------------------------------: | :--------------------------------------------------------------: |
| ![Analytics Dashboard](docs/screenshots/dashboard.png) | ![Secret Ballot Tally](docs/screenshots/elections.png) | ![Dynamic QR Assembly & Quorum](docs/screenshots/assemblies.png) |

## High-Level Architecture

```mermaid
flowchart LR
  Web["apps/web\nReact + Vite + Tailwind + shadcn/ui"] -->|REST + HttpOnly Cookies / Socket.IO| Api["apps/api\nNestJS + Prisma + BullMQ + Pino"]
  Shared["packages/shared\nZod + Shared Types"] --> Web
  Shared --> Api
  Api --> Pg[("PostgreSQL 16\nShared DB + organizationId")]
  Api --> Redis[("Redis 7\nBullMQ Queues")]
  Api --> S3[("MinIO / S3\nPDF Acts + Documents")]
  Api --> Smtp["Mailpit / SMTP\nBulk Notifications"]
```

## Tech Stack

| Layer                          | Technologies                                                                                                    |
| :----------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| **Monorepo**                   | `pnpm` workspaces + TypeScript `strict` + ESLint 9 + Prettier                                                   |
| **Backend (`apps/api`)**       | NestJS 11, Prisma 6, PostgreSQL 16, BullMQ/Redis 7, Socket.IO, Swagger/OpenAPI, Pino, Helmet, Throttler         |
| **Frontend (`apps/web`)**      | React 19, Vite 6, Tailwind CSS v4, shadcn/ui, TanStack Query, React Hook Form + Zod, Recharts, Socket.IO Client |
| **Shared (`packages/shared`)** | Zod schemas, role enums (`SUPER_ADMIN`, `ORG_ADMIN`, `VOCALIA`, `STUDENT`), and API contracts (`ESM` + `CJS`)   |
| **Local Infrastructure**       | Docker Compose: PostgreSQL 16, Redis 7, MinIO (S3), and Mailpit (SMTP)                                          |
| **CI/CD**                      | GitHub Actions (`build`, `prisma validate`, `lint`, `typecheck`, `test`)                                        |

## Monorepo Structure

```text
agora-campus/
├── .github/workflows/ci.yml   # Continuous verification pipeline
├── apps/
│   ├── api/                   # NestJS + Prisma + Swagger backend
│   └── web/                   # React + Vite + Tailwind + shadcn/ui frontend
├── packages/
│   └── shared/                # Shared Zod contracts and types (@agora/shared)
├── docs/
│   └── adr/                   # Architecture Decision Records
├── docker-compose.yml         # PostgreSQL 16, Redis 7, MinIO, Mailpit
├── .env.example               # Documented environment variables
└── package.json               # Monorepo scripts
```

## Local Quick Start

### Requirements

- **Node.js** >= 22
- **pnpm** >= 10 (`12.x` recommended)
- **Docker** and **Docker Compose**

### 1. Configure environment variables

```bash
cp .env.example .env
```

_(On Windows PowerShell: `Copy-Item .env.example .env`)_

### 2. Start local infrastructure

```bash
pnpm infra:up
```

Services available after starting `docker-compose.yml`:

| Service                      | Endpoint / Port                            | Purpose                                                    |
| :--------------------------- | :----------------------------------------- | :--------------------------------------------------------- |
| **Frontend (`apps/web`)**    | `http://localhost:5173`                    | Web application                                            |
| **Backend API (`apps/api`)** | `http://localhost:3000/api/v1`             | REST API                                                   |
| **Swagger / OpenAPI**        | `http://localhost:3000/api/docs`           | Interactive API documentation                              |
| **Healthcheck Readiness**    | `http://localhost:3000/api/v1/health`      | PostgreSQL and Redis status                                |
| **PostgreSQL 16**            | `localhost:5432`                           | Primary database                                           |
| **Redis 7**                  | `localhost:6379`                           | BullMQ queues (scheduled election closing and bulk emails) |
| **MinIO API / Console**      | `localhost:9000` / `http://localhost:9001` | Local S3 storage (`agora-campus`)                          |
| **Mailpit UI / SMTP**        | `http://localhost:8025` / `localhost:1025` | Test email inbox                                           |

### 3. Install dependencies, migrate DB, and seed demo data

```bash
pnpm install
pnpm --filter @agora/shared build
pnpm db:generate
pnpm db:deploy
pnpm db:seed
```

The seed is idempotent and creates 2 Student Councils (`cee-inf-uach` and `cee-med-usur`), 6 degree programs, and 6 demo accounts (common password: `AgoraDemo2026!`):

| Role          | Email                         | Organization           |
| :------------ | :---------------------------- | :--------------------- |
| `SUPER_ADMIN` | `superadmin@agoracampus.dev`  | Global platform        |
| `ORG_ADMIN`   | `presidencia@alumnos.uach.cl` | CEE Informática — UACh |
| `VOCALIA`     | `vocalia@alumnos.uach.cl`     | CEE Informática — UACh |
| `STUDENT`     | `estudiante@alumnos.uach.cl`  | CEE Informática — UACh |
| `ORG_ADMIN`   | `directiva@med.usur.edu`      | CEE Medicina — USur    |
| `STUDENT`     | `alumno@med.usur.edu`         | CEE Medicina — USur    |

### 4. Run development environment

```bash
pnpm dev
```

## Main Scripts

| Command                             | Description                                                            |
| :---------------------------------- | :--------------------------------------------------------------------- |
| `pnpm dev`                          | Builds `@agora/shared` in watch mode and starts API + Web              |
| `pnpm build`                        | Builds `shared`, `api`, and `web`                                      |
| `pnpm typecheck`                    | Runs static TypeScript checks across all packages                      |
| `pnpm lint`                         | Runs ESLint across the monorepo                                        |
| `pnpm test`                         | Runs unit and component tests in `api` (Jest) and `web` (Vitest)       |
| `pnpm test:e2e`                     | Runs HTTP E2E API tests against real PostgreSQL and Redis              |
| `pnpm db:generate`                  | Generates `@prisma/client` from `apps/api/prisma/schema.prisma`        |
| `pnpm db:validate`                  | Validates Prisma schema syntax and consistency                         |
| `pnpm db:deploy`                    | Applies pending SQL migrations to PostgreSQL                           |
| `pnpm db:seed`                      | Idempotently seeds 2 Student Councils, degree programs, and demo users |
| `pnpm infra:up` / `pnpm infra:down` | Starts or stops local Docker containers                                |

## Technical Decisions & Architecture (ADRs)

Key architectural decisions are documented in [`docs/adr/`](./docs/adr/README.md):

| ADR                                                                                  | Decision                                                                                    |
| :----------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------ |
| [ADR-0001](./docs/adr/0001-monorepo-y-stack-base.md)                                 | `pnpm` monorepo, base stack, and Level 3 multi-tenancy (`organizationId`)                   |
| [ADR-0002](./docs/adr/0002-autenticacion-jwt-refresh-y-rbac-multitenant.md)          | In-memory Access JWT, rotating Refresh Token (`HMAC-SHA256` in `HttpOnly` cookie), and RBAC |
| [ADR-0003](./docs/adr/0003-votaciones-secretas-bullmq-y-actas-sha256.md)             | Atomic secret ballots (`Ballot` UUIDv4), `BullMQ` delayed jobs, and `SHA-256` PDF acts      |
| [ADR-0004](./docs/adr/0004-asambleas-qr-hmac-y-quorum-socketio.md)                   | Dynamic `HMAC-SHA256` QR assemblies and live quorum via `Socket.IO`                         |
| [ADR-0005](./docs/adr/0005-documentos-sharp-feedback-anonimo-audit-y-mail-bullmq.md) | S3 documents + `Sharp`, true anonymous feedback, `AuditLog`, and `BullMQ` bulk email        |
| [ADR-0006](./docs/adr/0006-analitica-testing-e2e-y-despliegue-contenedores.md)       | `Recharts` analytics, E2E/component testing, and container deployment                       |

## License

Distributed under the MIT License. See [LICENSE](./LICENSE) for details.
