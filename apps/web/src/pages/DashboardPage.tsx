import { useQuery } from '@tanstack/react-query';
import type { HealthCheckDetail } from '@agora/shared';
import {
  Activity,
  Building2,
  Database,
  GraduationCap,
  RefreshCw,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { fetchHealth, fetchOrganizationDetail } from '@/lib/api';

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
              : 'Sin respuesta'}
          </p>
        </div>
      </div>
      <Badge variant={detail ? (isUp ? 'success' : 'destructive') : 'secondary'}>
        {detail ? (isUp ? 'Operativo' : 'Caído') : 'Desconocido'}
      </Badge>
    </div>
  );
}

export function DashboardPage() {
  const { user, activeOrgId, activeMembership, effectiveRole } = useAuth();

  const orgQuery = useQuery({
    queryKey: ['organization-detail', activeOrgId],
    queryFn: () => fetchOrganizationDetail(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const healthQuery = useQuery({
    queryKey: ['api-health'],
    queryFn: fetchHealth,
    retry: false,
    refetchInterval: 20_000,
  });

  const org = orgQuery.data;
  const health = healthQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {org ? org.name : `Hola, ${user?.firstName}`}
          </h1>
          <p className="text-sm text-muted-foreground">
            {org
              ? `Tenant activo: ${org.slug} · Identificador configurable: ${org.identifierLabel}`
              : 'Selecciona o crea una organización desde Organizaciones SaaS.'}
          </p>
        </div>

        <Badge variant="outline" className="gap-1.5 px-3 py-1">
          <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          Rol efectivo: {effectiveRole ?? 'N/A'}
        </Badge>
      </div>

      {org && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Carreras registradas</CardDescription>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <GraduationCap className="h-5 w-5 text-primary" />
                {org.counts?.careers ?? org.careers.length}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Catálogo dinámico aislado por <code>organizationId</code>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Membresías activas</CardDescription>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <Users className="h-5 w-5 text-primary" />
                {org.counts?.memberships ?? '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {activeMembership?.studentIdentifier
                ? `Tu ${org.identifierLabel}: ${activeMembership.studentIdentifier}`
                : 'Supervisión multi-tenant'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Dominios permitidos</CardDescription>
              <CardTitle className="flex items-center gap-2 text-base">
                <Building2 className="h-5 w-5 text-primary" />
                <span className="truncate font-mono text-sm">
                  {org.allowedDomains.map((d) => `@${d}`).join(', ') || 'Sin restricción'}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center gap-2 text-xs text-muted-foreground">
              <span
                className="inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: org.branding.primaryColor }}
              />
              <span>Primario {org.branding.primaryColor}</span>
              <span
                className="ml-2 inline-block h-3 w-3 rounded-full"
                style={{ backgroundColor: org.branding.secondaryColor }}
              />
              <span>Secundario {org.branding.secondaryColor}</span>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              Estado del Sistema en Vivo
            </CardTitle>
            <CardDescription>
              Readiness check en <code>/api/v1/health</code> (PostgreSQL 16 y Redis 7).
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void healthQuery.refetch()}
            disabled={healthQuery.isFetching}
          >
            <RefreshCw className={healthQuery.isFetching ? 'animate-spin' : ''} />
            Actualizar
          </Button>
        </CardHeader>

        <CardContent className="grid gap-3 md:grid-cols-2">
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
        </CardContent>
      </Card>
    </div>
  );
}
