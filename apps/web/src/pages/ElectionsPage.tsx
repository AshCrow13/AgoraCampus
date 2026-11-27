import type { CreateElectionInput, ElectionStatus } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Clock, Plus, Trash2, Vote } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, createElection, fetchElections } from '@/lib/api';

const STATUS_BADGE: Record<
  ElectionStatus,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' }
> = {
  DRAFT: { label: 'Borrador', variant: 'secondary' },
  SCHEDULED: { label: 'Programada', variant: 'warning' },
  OPEN: { label: 'Abierta', variant: 'success' },
  CLOSED: { label: 'Cerrada', variant: 'default' },
  CANCELLED: { label: 'Cancelada', variant: 'destructive' },
};

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ElectionsPage() {
  const { activeOrgId, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const canManage = effectiveRole === 'ORG_ADMIN' || effectiveRole === 'SUPER_ADMIN';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [endsAtLocal, setEndsAtLocal] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 2 * 60 * 60 * 1000)),
  );
  const [options, setOptions] = useState<Array<{ label: string; description: string }>>([
    { label: 'Opción A', description: '' },
    { label: 'Opción B', description: '' },
  ]);
  const [formError, setFormError] = useState<string | null>(null);

  const electionsQuery = useQuery({
    queryKey: ['elections', activeOrgId],
    queryFn: () => fetchElections(activeOrgId!),
    enabled: Boolean(activeOrgId),
    refetchInterval: 10_000,
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateElectionInput) => createElection(activeOrgId!, payload),
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      setOptions([
        { label: 'Opción A', description: '' },
        { label: 'Opción B', description: '' },
      ]);
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['elections', activeOrgId] });
    },
    onError: (error) => {
      setFormError(error instanceof ApiError ? error.message : 'No se pudo crear la votación.');
    },
  });

  const applyPresetMinutes = (minutes: number) => {
    setEndsAtLocal(toLocalDateTimeInput(new Date(Date.now() + minutes * 60 * 1000)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedDate = new Date(endsAtLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setFormError('Fecha de cierre inválida.');
      return;
    }

    const cleanOptions = options
      .map((opt) => ({
        label: opt.label.trim(),
        description: opt.description.trim() || undefined,
      }))
      .filter((opt) => opt.label.length > 0);

    if (cleanOptions.length < 2) {
      setFormError('Debes definir al menos 2 opciones válidas.');
      return;
    }

    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      endsAt: parsedDate.toISOString(),
      options: cleanOptions,
    });
  };

  const elections = electionsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Votaciones Secretas Auditables</h1>
        <p className="text-sm text-muted-foreground">
          Separación atómica entre comprobante de participación (<code>VotingReceipt</code>) y voto
          secreto (<code>Ballot</code>), cierre automático con BullMQ y actas PDF con SHA-256.
        </p>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" />
              Nueva votación (borrador)
            </CardTitle>
            <CardDescription>
              Luego de crearla podrás abrirla para programar su cierre automático en BullMQ.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="electionTitle">Título</Label>
                  <Input
                    id="electionTitle"
                    placeholder="Ej. Consulta Reforma Estatutos 2026"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="electionEndsAt">Fecha y hora de cierre</Label>
                  <Input
                    id="electionEndsAt"
                    type="datetime-local"
                    value={endsAtLocal}
                    onChange={(e) => setEndsAtLocal(e.target.value)}
                    required
                  />
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => applyPresetMinutes(2)}
                    >
                      +2 min (Demo BullMQ)
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => applyPresetMinutes(60)}
                    >
                      +1 hora
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => applyPresetMinutes(24 * 60)}
                    >
                      +24 horas
                    </Button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="electionDescription">Descripción (opcional)</Label>
                <Input
                  id="electionDescription"
                  placeholder="Contexto de la elección o consulta..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>Opciones de voto</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setOptions((prev) => [...prev, { label: '', description: '' }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Agregar opción
                  </Button>
                </div>

                <div className="space-y-2">
                  {options.map((opt, idx) => (
                    <div key={idx} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                      <Input
                        placeholder={`Opción ${idx + 1}`}
                        value={opt.label}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item,
                            ),
                          )
                        }
                        required
                      />
                      <Input
                        placeholder="Subtítulo o lista (opcional)"
                        value={opt.description}
                        onChange={(e) =>
                          setOptions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, description: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={options.length <= 2}
                        onClick={() =>
                          setOptions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Eliminar opción"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {formError && <p className="text-xs text-destructive">{formError}</p>}

              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creando...' : 'Crear votación en borrador'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {elections.map((election) => {
          const badge = STATUS_BADGE[election.status];
          return (
            <Card key={election.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                  {election.hasVoted && (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Voto emitido
                    </Badge>
                  )}
                </div>
                <CardTitle className="flex items-start gap-2 text-lg">
                  <Vote className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span>{election.title}</span>
                </CardTitle>
                {election.description && (
                  <CardDescription>{election.description}</CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Cierre: {new Date(election.endsAt).toLocaleString()}
                  </span>
                  <span>· {election.optionsCount} opciones</span>
                  <span>· {election.totalReceipts} votos</span>
                </div>

                {election.myReceiptCode && (
                  <p className="rounded-md bg-secondary/70 px-3 py-1.5 font-mono text-xs">
                    Tu comprobante: {election.myReceiptCode}
                  </p>
                )}

                <Button asChild variant="outline" className="w-full">
                  <Link to={`/app/elections/${election.id}`}>
                    Abrir urna / detalles
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}

        {!electionsQuery.isLoading && elections.length === 0 && (
          <Card className="md:col-span-2">
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Aún no hay votaciones disponibles en este Centro de Estudiantes.
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
