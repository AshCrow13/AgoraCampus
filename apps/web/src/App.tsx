import { useQuery } from '@tanstack/react-query';
import type { HealthCheckDetail } from '@agora/shared';
import {
  Activity,
  BarChart3,
  Building2,
  Database,
  ExternalLink,
  FileText,
  HardDrive,
  Mail,
  QrCode,
  RefreshCw,
  Server,
  ShieldCheck,
  Vote,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { API_BASE_URL, fetchHealth } from '@/lib/api';

const MILESTONES = [
  {
    id: 'Hito 0',
    title: 'Fundación Monorepo & Infra',
    status: 'Completado',
    description:
      'pnpm workspaces, Docker Compose (PostgreSQL 16, Redis 7, MinIO, Mailpit), NestJS + Prisma, Vite + shadcn/ui y CI.',
    icon: Server,
  },
  {
    id: 'Hito 1',
    title: 'Multi-Tenancy, Auth & RBAC',
    status: 'Próximo',
    description:
      'Access JWT + Refresh Token en cookie HttpOnly, Organization, Career, Membership y acceso rápido Demo con 2 CEE.',
    icon: Building2,
  },
  {
    id: 'Hito 2',
    title: 'Votaciones Secretas Auditables',
    status: 'Planificado',
    description:
      'VotingReceipt separado de Ballot en transacción atómica, cierre con BullMQ delayed jobs y actas PDF con SHA-256.',
    icon: Vote,
  },
  {
    id: 'Hito 3',
    title: 'Asambleas & Quórum en Vivo',
    status: 'Planificado',
    description:
      'Registro de asistencia con QR dinámico rotativo firmado por HMAC y quórum en tiempo real vía Socket.IO.',
    icon: QrCode,
  },
  {
    id: 'Hito 4',
    title: 'Documentos, Feedback & AuditLog',
    status: 'Planificado',
    description:
      'S3/MinIO + Sharp con URLs prefirmadas, buzón de feedback anónimo real, bitácora y correos en lote con BullMQ.',
    icon: FileText,
  },
  {
    id: 'Hito 5',
    title: 'Analítica, Tests & Deploy',
    status: 'Planificado',
    description:
      'Dashboard analítico con Recharts, suite unitaria/integración/E2E, ADRs consolidados y despliegue en vivo.',
    icon: BarChart3,
  },
] as const;

const LOCAL_SERVICES = [
  {
    name: 'Swagger / OpenAPI',
    url: `${API_BASE_URL || 'http://localhost:3000'}/api/docs`,
    port: ':3000/api/docs',
    description: 'Especificación interactiva de endpoints de NestJS.',
    icon: ShieldCheck,
  },
  {
    name: 'MinIO Console (S3)',
    url: 'http://localhost:9001',
    port: ':9001',
    description: 'Almacenamiento local compatible con S3 para actas y documentos.',
    icon: HardDrive,
  },
  {
    name: 'Mailpit (SMTP)',
    url: 'http://localhost:8025',
    port: ':8025',
    description: 'Bandeja local para validar correos transaccionales y en lote.',
    icon: Mail,
  },
] as const;

function ServiceStatusRow({
  label,
  detail,
  icon: Icon,
}: {
  label: string;
  detail?: HealthCheckDetail;
  icon: typeof Database;
}) {
  const isUp = detail?.status === 'up';

  return (
    <div className="flex items-center justify-between rounded-lg border bg-background/60 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-md bg-secondary text-foreground">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">
            {detail
              ? detail.message
                ? detail.message
                : `Latencia: ${detail.latencyMs} ms`
              : 'Sin respuesta de la API'}
          </p>
        </div>
      </div>
      <Badge variant={detail ? (isUp ? 'success' : 'destructive') : 'secondary'}>
        {detail ? (isUp ? 'Operativo' : 'Caído') : 'Desconocido'}
      </Badge>
    </div>
  );
}

export function App() {
  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchHealth,
    retry: false,
    refetchInterval: 15000,
  });

  const health = healthQuery.data;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b bg-card/80 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary font-bold text-primary-foreground">
              AC
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight">Agora Campus</h1>
                <Badge variant="secondary">Hito 0 · Fundación</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Plataforma SaaS multi-tenant para Centros de Estudiantes universitarios
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void healthQuery.refetch()}
            disabled={healthQuery.isFetching}
          >
            <RefreshCw className={healthQuery.isFetching ? 'animate-spin' : ''} />
            Verificar estado
          </Button>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">
        <section className="grid gap-6 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader className="flex flex-row items-start justify-between gap-4">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-5 w-5 text-primary" />
                  Estado del Sistema en Vivo
                </CardTitle>
                <CardDescription>
                  Verificación de readiness sobre <code>/api/v1/health</code> (PostgreSQL 16 y
                  Redis 7).
                </CardDescription>
              </div>
              <Badge
                variant={
                  health
                    ? health.status === 'ok'
                      ? 'success'
                      : 'warning'
                    : healthQuery.isError
                      ? 'destructive'
                      : 'secondary'
                }
              >
                {health
                  ? health.status === 'ok'
                    ? 'Saludable'
                    : 'Degradado'
                  : healthQuery.isError
                    ? 'API desconectada'
                    : 'Consultando...'}
              </Badge>
            </CardHeader>

            <CardContent className="space-y-3">
              <ServiceStatusRow
                label="PostgreSQL 16 (Prisma)"
                detail={health?.checks.database}
                icon={Database}
              />
              <ServiceStatusRow
                label="Redis 7 (BullMQ / Socket.IO)"
                detail={health?.checks.redis}
                icon={Server}
              />

              {healthQuery.isError ? (
                <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                  No se pudo conectar con el backend en{' '}
                  <code>{API_BASE_URL || 'http://localhost:3000'}</code>. Inicia la infraestructura
                  con <code>pnpm infra:up</code> y el servidor con <code>pnpm dev</code>.
                </p>
              ) : health ? (
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
                  <span>Servicio: {health.service}</span>
                  <span>Versión: {health.version}</span>
                  <span>Entorno: {health.environment}</span>
                  <span>Uptime: {health.uptimeSeconds}s</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Servicios Locales</CardTitle>
              <CardDescription>
                Herramientas de desarrollo incluidas en <code>docker-compose.yml</code> y API.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {LOCAL_SERVICES.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.name}
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-secondary/60"
                  >
                    <div className="flex items-start gap-3">
                      <Icon className="mt-0.5 h-4 w-4 text-primary" />
                      <div>
                        <p className="text-sm font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                      {item.port}
                      <ExternalLink className="h-3 w-3" />
                    </span>
                  </a>
                );
              })}
            </CardContent>
          </Card>
        </section>

        <section className="space-y-4">
          <div>
            <h2 className="text-base font-semibold tracking-tight">
              Roadmap de Arquitectura (Hitos 0–5)
            </h2>
            <p className="text-sm text-muted-foreground">
              Base multi-tenant compartida con aislamiento estricto por <code>organizationId</code>.
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {MILESTONES.map((milestone) => {
              const Icon = milestone.icon;
              return (
                <Card key={milestone.id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-primary">
                        <Icon className="h-4 w-4" />
                        {milestone.id}
                      </span>
                      <Badge
                        variant={
                          milestone.status === 'Completado'
                            ? 'success'
                            : milestone.status === 'Próximo'
                              ? 'default'
                              : 'secondary'
                        }
                      >
                        {milestone.status}
                      </Badge>
                    </div>
                    <CardTitle className="pt-1 text-base">{milestone.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground">{milestone.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
export default App;
