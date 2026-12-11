# Guía de Despliegue a Producción — Agora Campus

Este documento describe cómo desplegar **Agora Campus** en entornos productivos usando contenedores Docker o plataformas PaaS (Railway / Render / Fly.io + Vercel).

## 1. Requisitos previos de infraestructura

1. **PostgreSQL 16** con base de datos dedicada y string de conexión (`DATABASE_URL`).
2. **Redis 7** accesible por URL (`REDIS_URL`) para colas **BullMQ** (cierre automático de elecciones y correos en lote) y estado futuro compartido.
3. **Almacenamiento S3-compatible** (AWS S3, Cloudflare R2, MinIO administrado o DigitalOcean Spaces) con bucket privado (`S3_BUCKET`).
4. **Servidor SMTP autenticado** (Resend SMTP, Amazon SES, Postmark o SendGrid) con remitente verificado (`SMTP_FROM`).

## 2. Variables de entorno obligatorias en producción

En `NODE_ENV=production`, [`apps/api/src/config/env.schema.ts`](../apps/api/src/config/env.schema.ts) **bloquea el arranque** si detecta valores por defecto de desarrollo. Configura obligatoriamente:

| Variable                                                                                         | Valor requerido en producción                                                                     |
| :----------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                                                                                       | `production`                                                                                      |
| `DEMO_MODE`                                                                                      | `false` (forzado por código en producción salvo `ALLOW_SHOWCASE_DEMO=true`)                       |
| `ALLOW_SHOWCASE_DEMO`                                                                            | `false` en producción real; `true` solo en entornos públicos de demo/portafolio                   |
| `SWAGGER_ENABLED`                                                                                | `false` recomendado en producción                                                                 |
| `CORS_ORIGINS`                                                                                   | Dominio(s) exactos del frontend (ej. `https://app.agoracampus.cl`)                                |
| `JWT_ACCESS_SECRET`                                                                              | Secreto aleatorio >= 32 caracteres (distinto de dev)                                              |
| `JWT_REFRESH_SECRET`                                                                             | Secreto aleatorio distinto de `JWT_ACCESS_SECRET` (>= 32 chars)                                   |
| `COOKIE_SECURE`                                                                                  | `true` (obligatorio sobre HTTPS)                                                                  |
| `COOKIE_SAME_SITE`                                                                               | `lax` por defecto; usa `none` (con `COOKIE_SECURE=true`) si web y API están en dominios distintos |
| `COOKIE_DOMAIN`                                                                                  | Dominio compartido si API y Web están en subdominios                                              |
| `DATABASE_URL`                                                                                   | URI PostgreSQL 16 productiva                                                                      |
| `REDIS_URL`                                                                                      | URI Redis 7 (con usuario/contraseña si aplica)                                                    |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE` | Credenciales reales del bucket S3/R2 (nunca `minioadmin`)                                         |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`                   | Credenciales SMTP reales                                                                          |
| `VITE_API_URL`                                                                                   | URL pública del backend al compilar `apps/web` (ej. `https://api.agoracampus.cl`)                 |

## 3. Opción A — Despliegue con Docker Compose productivo

1. Copia [.env.example](../.env.example) a `.env` y completa todas las variables productivas.
2. Construye y levanta los servicios definidos en [`docker-compose.prod.yml`](../docker-compose.prod.yml):

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

El contenedor de `apps/api` ejecuta automáticamente `prisma migrate deploy` antes de levantar `node apps/api/dist/main.js`, expone el puerto `3000` y reporta salud en `GET /api/v1/health`.

> [!IMPORTANT]
> `docker-compose.prod.yml` fija `COOKIE_SECURE=true` en la API y expone Nginx por el puerto `80`. Para que los navegadores almacenen la cookie `HttpOnly; Secure` del refresh token, coloca delante un proxy inverso o balanceador con terminación TLS/HTTPS (Caddy, Traefik, Cloudflare o ALB).

## 4. Opción B — PaaS (Railway / Render + Vercel / Cloudflare Pages)

### Backend (`apps/api`)

- **Build Command:** `pnpm install --frozen-lockfile && pnpm --filter @agora/shared build && pnpm db:generate && pnpm --filter @agora/api build`
- **Start / Release:** ejecutar `pnpm db:deploy` como comando de release y `node apps/api/dist/main.js` como start.
- **Healthcheck Path:** `/api/v1/health` (HTTP `200`, valida PostgreSQL + Redis).
- **WebSockets:** habilitar Sticky Sessions si escalas a múltiples réplicas o conectar adaptador Redis de Socket.IO.

### Frontend (`apps/web`)

- **Root Directory:** raíz del monorepo o build con workspace filter.
- **Build Command:** `pnpm install --frozen-lockfile && pnpm --filter @agora/shared build && pnpm --filter @agora/web build`
- **Output Directory:** `apps/web/dist`
- **SPA Fallback:** reescribir cualquier ruta distinta a archivo estático hacia `/index.html` (ya incluido en [`apps/web/nginx.conf`](../apps/web/nginx.conf)).

## 5. Seed inicial opcional (solo staging / demo)

Para entornos de demostración (nunca productivo real con estudiantes reales):

```bash
pnpm db:seed
```

## 6. Verificación post-despliegue

1. `curl -f https://<tu-api>/api/v1/health` responde `{"status":"ok", ...}` con `database: up` y `redis: up`.
2. Iniciar sesión desde el frontend verifica emisión de `accessToken` + cookie `HttpOnly` `Secure` y carga de analíticas (`/dashboard` -> `/api/v1/organizations/:id/analytics`).
3. Probar subida documental S3/R2 + descarga por presigned URL y emisión de correo de prueba.
