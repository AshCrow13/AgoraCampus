# ADR-0002: Autenticación JWT + Refresh Token Rotativo y RBAC Multi-Tenant

- **Estado:** Aceptado
- **Fecha:** 2026-11-27

## Contexto

Agora Campus opera como un SaaS multi-tenant donde un mismo estudiante o dirigente puede pertenecer a una organización específica (CEE) con un rol distinto (`ORG_ADMIN`, `VOCALIA`, `STUDENT`) o administrar la plataforma (`SUPER_ADMIN`). Se requiere autenticación segura resistente a XSS/CSRF y aislamiento estricto entre organizaciones para evitar fugas de datos cross-tenant.

## Decisión

1. **Access Token JWT de corta duración en memoria:**
   - El frontend almacena el `accessToken` exclusivamente en memoria JS (nunca en `localStorage` ni `sessionStorage`) y lo envía en el header `Authorization: Bearer <token>`.
   - Al recargar la página, el cliente realiza un refresh silencioso contra `POST /api/v1/auth/refresh`.

2. **Refresh Token opaco rotativo en cookie `HttpOnly`:**
   - Se genera un token opaco aleatorio (`randomBytes(48)`), cuya huella `SHA-256` se persiste en la tabla `refresh_tokens` con `familyId` y `expiresAt`.
   - Se entrega en una cookie `HttpOnly` (`agora_refresh_token`, `sameSite=lax`, `path=/api/v1/auth`).
   - Cada uso rota el token en una transacción atómica (`revokedAt` + `replacedById`). Si llega un token ya revocado (**reuse detection**), se revoca toda la familia `familyId` y se rechaza con `401 Unauthorized`.

3. **Aislamiento Multi-Tenant y RBAC por organización:**
   - `TenantGuard` extrae `organizationId` desde `:organizationId` o header `x-organization-id`, valida la existencia/estado de la `Organization` y exige una `Membership` activa (excepto `SUPER_ADMIN`).
   - `RolesGuard` evalúa `@SuperAdminOnly()` y `@Roles(...)` sobre `request.tenant.membership.role`.
   - Ningún miembro `ORG_ADMIN` o `STUDENT` de un CEE puede acceder a recursos de otro CEE (recibe `403 Forbidden`).

4. **Modo Demo protegido por entorno:**
   - El endpoint `GET /api/v1/auth/demo-accounts` solo devuelve credenciales de prueba cuando `DEMO_MODE=true` y `NODE_ENV !== 'production'`.

## Consecuencias

### Positivas

- Protección frente a robo de refresh tokens vía XSS y detección temprana de reuso tras robo de cookie.
- Separación clara entre autenticación (`JwtAuthGuard`), pertenencia al tenant (`TenantGuard`) y autorización por rol (`RolesGuard`).

### Negativas / Riesgos

- El modo `sameSite=lax` asume que API y Web comparten sitio o usan proxy en desarrollo (`/api` en Vite). En despliegues cross-site se deberá configurar `COOKIE_SECURE=true` y política `SameSite=None` o dominio compartido.

## Alternativas consideradas

1. **Guardar ambos tokens en `localStorage`:** Descartado por exposición directa ante vulnerabilidades XSS.
2. **Sesiones stateful completas en Redis para cada request:** Descartado para mantener validación stateless rápida en Access JWT reservando estado en BD solo para rotación/revocación de Refresh Tokens.
