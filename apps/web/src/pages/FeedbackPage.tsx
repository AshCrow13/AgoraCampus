import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
  type FeedbackCategory,
  type FeedbackStatus,
} from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock, MessageSquareLock, Search, Send } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiError,
  fetchFeedbackInbox,
  respondFeedback,
  submitFeedback,
  trackFeedback,
} from '@/lib/api';

export function FeedbackPage() {
  const { activeOrgId, activeMembership, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const canManage =
    effectiveRole === 'ORG_ADMIN' || effectiveRole === 'VOCALIA' || effectiveRole === 'SUPER_ADMIN';

  const [category, setCategory] = useState<FeedbackCategory>('SUGERENCIA');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(true);
  const [createdTracking, setCreatedTracking] = useState<string | null>(null);
  const [trackCode, setTrackCode] = useState('');
  const [responseDrafts, setResponseDrafts] = useState<
    Record<string, { status: FeedbackStatus; adminResponse: string }>
  >({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const inboxQuery = useQuery({
    queryKey: ['feedback-inbox', activeOrgId],
    queryFn: () => fetchFeedbackInbox(activeOrgId!),
    enabled: Boolean(activeOrgId && canManage),
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      submitFeedback(activeOrgId!, {
        category,
        subject: subject.trim(),
        message: message.trim(),
        isAnonymous,
      }),
    onSuccess: async (created) => {
      setSubject('');
      setMessage('');
      setCreatedTracking(created.trackingCode);
      setTrackCode(created.trackingCode);
      setErrorMsg(null);
      if (canManage) {
        await queryClient.invalidateQueries({ queryKey: ['feedback-inbox', activeOrgId] });
      }
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo enviar el feedback.'),
  });

  const trackMutation = useMutation({
    mutationFn: () => trackFeedback(activeOrgId!, trackCode),
    onSuccess: () => setErrorMsg(null),
    onError: (err) =>
      setErrorMsg(
        err instanceof ApiError ? err.message : 'No se pudo consultar el código de seguimiento.',
      ),
  });

  const respondMutation = useMutation({
    mutationFn: ({
      id,
      status,
      adminResponse,
    }: {
      id: string;
      status: FeedbackStatus;
      adminResponse: string;
    }) => respondFeedback(activeOrgId!, id, { status, adminResponse }),
    onSuccess: async () => {
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['feedback-inbox', activeOrgId] });
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo guardar la respuesta.'),
  });

  const inbox = inboxQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Buzón de Feedback</h1>
        <p className="text-sm text-muted-foreground">
          Cuando activas el modo anónimo, el servidor almacena{' '}
          <code>submittedByMembershipId = null</code> para garantizar anonimato real con código de
          seguimiento.
        </p>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {activeMembership && (
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MessageSquareLock className="h-5 w-5 text-primary" />
                Enviar sugerencia o reclamo
              </CardTitle>
              <CardDescription>
                Recibirás un código para consultar la respuesta oficial.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitMutation.mutate();
                }}
                className="space-y-4"
              >
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="fbCat">Categoría</Label>
                    <Select
                      id="fbCat"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as FeedbackCategory)}
                    >
                      {FEEDBACK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="fbSubject">Asunto</Label>
                    <Input
                      id="fbSubject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Ej. Horarios sala de estudio"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="fbMessage">Mensaje</Label>
                  <textarea
                    id="fbMessage"
                    rows={4}
                    className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Describe tu propuesta o inquietud..."
                    required
                  />
                </div>

                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    className="h-4 w-4 rounded border-input"
                  />
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Lock className="h-3.5 w-3.5 text-primary" />
                    Envío 100% anónimo (sin vínculo de identidad en base de datos)
                  </span>
                </label>

                {createdTracking && (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                    Enviado. Guarda tu código de seguimiento:{' '}
                    <strong className="font-mono">{createdTracking}</strong>
                  </p>
                )}

                <Button type="submit" disabled={submitMutation.isPending}>
                  <Send className="h-4 w-4" />
                  {submitMutation.isPending ? 'Enviando...' : 'Enviar feedback'}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}

        <Card className={activeMembership ? 'lg:col-span-5' : 'lg:col-span-12'}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Search className="h-5 w-5 text-primary" />
              Seguimiento por código
            </CardTitle>
            <CardDescription>
              Consulta el estado y la respuesta usando tu código (ej. <code>FB-DEMO-UACH</code>).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Input
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="FB-XXXX-XXXX"
              />
              <Button
                variant="outline"
                disabled={!trackCode.trim() || trackMutation.isPending}
                onClick={() => trackMutation.mutate()}
              >
                Buscar
              </Button>
            </div>

            {trackMutation.data && (
              <div className="rounded-lg border bg-secondary/50 p-3 text-xs">
                {trackMutation.data.found ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{trackMutation.data.subject}</span>
                      <Badge variant="outline">{trackMutation.data.status}</Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {trackMutation.data.adminResponse ?? 'Aún sin respuesta oficial.'}
                    </p>
                  </div>
                ) : (
                  <p className="text-muted-foreground">
                    No se encontró el código {trackMutation.data.trackingCode}.
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bandeja del CEE ({inbox.length})</CardTitle>
            <CardDescription>Gestión y respuesta oficial para ORG_ADMIN y VOCALIA.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {inbox.map((item) => {
              const draft = responseDrafts[item.id] ?? {
                status: item.status === 'OPEN' ? ('IN_REVIEW' as FeedbackStatus) : item.status,
                adminResponse: item.adminResponse ?? '',
              };
              return (
                <div key={item.id} className="space-y-3 rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">{item.subject}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.category} · Código{' '}
                        <span className="font-mono">{item.trackingCode}</span> ·{' '}
                        {item.isAnonymous ? 'Anónimo real' : `Autor: ${item.author?.fullName}`}
                      </p>
                    </div>
                    <Badge variant="secondary">{item.status}</Badge>
                  </div>

                  <p className="text-sm text-muted-foreground">{item.message}</p>

                  <div className="grid gap-2 sm:grid-cols-[160px_1fr_auto]">
                    <Select
                      value={draft.status}
                      onChange={(e) =>
                        setResponseDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, status: e.target.value as FeedbackStatus },
                        }))
                      }
                    >
                      {FEEDBACK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </Select>

                    <Input
                      placeholder="Escribe la respuesta oficial..."
                      value={draft.adminResponse}
                      onChange={(e) =>
                        setResponseDrafts((prev) => ({
                          ...prev,
                          [item.id]: { ...draft, adminResponse: e.target.value },
                        }))
                      }
                    />

                    <Button
                      size="sm"
                      disabled={!draft.adminResponse.trim() || respondMutation.isPending}
                      onClick={() =>
                        respondMutation.mutate({
                          id: item.id,
                          status: draft.status,
                          adminResponse: draft.adminResponse,
                        })
                      }
                    >
                      Responder
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
