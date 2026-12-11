import { ORG_ROLES, type OrgRole } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Mail, Send } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, createMailBroadcast, fetchMailBroadcasts } from '@/lib/api';

export function MailBroadcastsPage() {
  const { activeOrgId } = useAuth();
  const queryClient = useQueryClient();

  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [targetRole, setTargetRole] = useState<string>('ALL');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const broadcastsQuery = useQuery({
    queryKey: ['mail-broadcasts', activeOrgId],
    queryFn: () => fetchMailBroadcasts(activeOrgId!),
    enabled: Boolean(activeOrgId),
    refetchInterval: 5_000,
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      createMailBroadcast(activeOrgId!, {
        subject: subject.trim(),
        bodyText: bodyText.trim(),
        targetRole: targetRole === 'ALL' ? null : (targetRole as OrgRole),
      }),
    onSuccess: async () => {
      setSubject('');
      setBodyText('');
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['mail-broadcasts', activeOrgId] });
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo encolar el envío.'),
  });

  const broadcasts = broadcastsQuery.data ?? [];

  const mailpitUrl =
    (import.meta.env.VITE_MAILPIT_URL as string | undefined)?.trim() ||
    (import.meta.env.DEV ? 'http://localhost:8025' : '');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Correos en Lote (BullMQ)</h1>
          <p className="text-sm text-muted-foreground">
            Despacho asíncrono por colas Redis/BullMQ hacia el servidor SMTP configurado.
          </p>
        </div>

        {mailpitUrl && (
          <Button asChild variant="outline" size="sm">
            <a href={mailpitUrl} target="_blank" rel="noreferrer">
              Abrir Mailpit UI
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
        )}
      </div>

      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mail className="h-5 w-5 text-primary" />
            Nuevo comunicado masivo
          </CardTitle>
          <CardDescription>Disponible para ORG_ADMIN, VOCALIA y SUPER_ADMIN.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
              <div className="space-y-1.5">
                <Label htmlFor="mailSubject">Asunto</Label>
                <Input
                  id="mailSubject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Ej. Convocatoria Asamblea Extraordinaria"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mailTarget">Audiencia</Label>
                <Select
                  id="mailTarget"
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                >
                  <option value="ALL">Todo el CEE activo</option>
                  {ORG_ROLES.map((r) => (
                    <option key={r} value={r}>
                      Solo {r}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="mailBody">Mensaje</Label>
              <textarea
                id="mailBody"
                rows={4}
                className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Redacta el comunicado oficial para tus estudiantes..."
                required
              />
            </div>

            <Button type="submit" disabled={sendMutation.isPending}>
              <Send className="h-4 w-4" />
              {sendMutation.isPending ? 'Encolando lote...' : 'Encolar envío en lote'}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Historial de envíos ({broadcasts.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {broadcasts.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium">{item.subject}</p>
                <p className="text-xs text-muted-foreground">
                  Audiencia: {item.targetRole ?? 'Todos'} · Enviados: {item.sentCount}/
                  {item.totalRecipients} · Por {item.createdByName}
                </p>
              </div>
              <Badge
                variant={
                  item.status === 'COMPLETED'
                    ? 'success'
                    : item.status === 'FAILED'
                      ? 'destructive'
                      : 'secondary'
                }
              >
                {item.status}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
