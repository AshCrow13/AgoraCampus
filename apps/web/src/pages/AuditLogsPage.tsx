import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAuditLogs } from '@/lib/api';

export function AuditLogsPage() {
  const { activeOrgId } = useAuth();

  const auditQuery = useQuery({
    queryKey: ['audit-logs', activeOrgId],
    queryFn: () => fetchAuditLogs(activeOrgId!),
    enabled: Boolean(activeOrgId),
    refetchInterval: 15_000,
  });

  const logs = auditQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Bitácora de Auditoría</h1>
        <p className="text-sm text-muted-foreground">
          Trazabilidad de acciones administrativas por organización (<code>AuditLog</code>).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ScrollText className="h-5 w-5 text-primary" />
            Eventos recientes ({logs.length})
          </CardTitle>
          <CardDescription>Visible solo para ORG_ADMIN, VOCALIA y SUPER_ADMIN.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {logs.map((log) => (
            <div
              key={log.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-xs"
            >
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Badge variant="outline">{log.action}</Badge>
                  <span className="font-mono text-muted-foreground">
                    {log.entityType}
                    {log.entityId ? `:${log.entityId}` : ''}
                  </span>
                </div>
                <p className="text-muted-foreground">
                  {log.actor ? `${log.actor.fullName} (${log.actor.email})` : 'Sistema'}
                  {log.ipAddress ? ` · IP ${log.ipAddress}` : ''}
                </p>
              </div>
              <span className="text-muted-foreground">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}

          {!auditQuery.isLoading && logs.length === 0 && (
            <p className="text-sm text-muted-foreground">Aún no hay eventos registrados.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
