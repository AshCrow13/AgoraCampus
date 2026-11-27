import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AssemblyStatus,
  type CreateAssemblyInput,
  createAssemblySchema,
} from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Calendar, CheckCircle2, MapPin, Plus, QrCode, Users } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, createAssembly, fetchAssemblies } from '@/lib/api';

const STATUS_BADGE: Record<
  AssemblyStatus,
  { label: string; variant: 'default' | 'secondary' | 'success' | 'warning' | 'destructive' }
> = {
  SCHEDULED: { label: 'Programada', variant: 'secondary' },
  OPEN: { label: 'En curso', variant: 'success' },
  CLOSED: { label: 'Cerrada', variant: 'default' },
  CANCELLED: { label: 'Cancelada', variant: 'destructive' },
};

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AssembliesPage() {
  const { activeOrgId, effectiveRole } = useAuth();
  const queryClient = useQueryClient();
  const [scheduledLocal, setScheduledLocal] = useState(defaultDateTimeLocal);
  const [formError, setFormError] = useState<string | null>(null);

  const canManage =
    effectiveRole === 'ORG_ADMIN' ||
    effectiveRole === 'VOCALIA' ||
    effectiveRole === 'SUPER_ADMIN';

  const assembliesQuery = useQuery({
    queryKey: ['assemblies', activeOrgId],
    queryFn: () => fetchAssemblies(activeOrgId!),
    enabled: Boolean(activeOrgId),
    refetchInterval: 15_000,
  });

  const form = useForm({
    resolver: zodResolver(createAssemblySchema),
    defaultValues: {
      title: '',
      description: '',
      location: '',
      scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      quorumPercentage: 30,
      qrRotationSeconds: 30,
    },
  });

  const createMutation = useMutation({
    mutationFn: (payload: CreateAssemblyInput) => createAssembly(activeOrgId!, payload),
    onSuccess: async () => {
      form.reset({
        title: '',
        description: '',
        location: '',
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        quorumPercentage: 30,
        qrRotationSeconds: 30,
      });
      setFormError(null);
      await queryClient.invalidateQueries({ queryKey: ['assemblies', activeOrgId] });
    },
    onError: (err) => {
      setFormError(err instanceof ApiError ? err.message : 'No se pudo programar la asamblea.');
    },
  });

  const onSubmit = (values: CreateAssemblyInput) => {
    const parsedDate = new Date(scheduledLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setFormError('Fecha de inicio inválida.');
      return;
    }

    createMutation.mutate({
      ...values,
      description: values.description?.trim() || undefined,
      location: values.location?.trim() || undefined,
      scheduledAt: parsedDate.toISOString(),
    });
  };

  const assemblies = assembliesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Asambleas y Quórum en Vivo</h1>
        <p className="text-sm text-muted-foreground">
          Control de asistencia mediante código QR dinámico rotativo (HMAC-SHA256) y actualización de
          quórum en tiempo real vía Socket.IO.
        </p>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" />
              Programar asamblea
            </CardTitle>
            <CardDescription>Disponible para ORG_ADMIN, VOCALIA y SUPER_ADMIN.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void form.handleSubmit((v) => onSubmit(v))(e)}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="asmTitle">Título</Label>
                <Input
                  id="asmTitle"
                  placeholder="Ej. Asamblea General Extraordinaria"
                  {...form.register('title')}
                />
                {form.formState.errors.title && (
                  <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="asmLocation">Lugar / Enlace</Label>
                <Input
                  id="asmLocation"
                  placeholder="Auditorio Central / Sala Zoom"
                  {...form.register('location')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="asmScheduled">Fecha y hora programada</Label>
                <Input
                  id="asmScheduled"
                  type="datetime-local"
                  value={scheduledLocal}
                  onChange={(e) => {
                    setScheduledLocal(e.target.value);
                    const parsed = new Date(e.target.value);
                    if (!Number.isNaN(parsed.getTime())) {
                      form.setValue('scheduledAt', parsed.toISOString());
                    }
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="asmQuorum">Quórum (%)</Label>
                  <Input
                    id="asmQuorum"
                    type="number"
                    min={1}
                    max={100}
                    {...form.register('quorumPercentage')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="asmRotation">Rotación QR (s)</Label>
                  <Input
                    id="asmRotation"
                    type="number"
                    min={10}
                    max={120}
                    {...form.register('qrRotationSeconds')}
                  />
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="asmDesc">Tabla / Descripción (opcional)</Label>
                <Input
                  id="asmDesc"
                  placeholder="Puntos principales a tratar..."
                  {...form.register('description')}
                />
              </div>

              <div className="sm:col-span-2">
                {formError && <p className="mb-2 text-xs text-destructive">{formError}</p>}
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Guardando...' : 'Programar asamblea'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {assemblies.map((assembly) => {
          const badge = STATUS_BADGE[assembly.status];
          return (
            <Card key={assembly.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={badge.variant}>{badge.label}</Badge>
                  {assembly.hasCheckedIn && (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Asistencia registrada
                    </Badge>
                  )}
                </div>

                <CardTitle className="flex items-start gap-2 text-lg">
                  <QrCode className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span>{assembly.title}</span>
                </CardTitle>

                {assembly.description && (
                  <CardDescription>{assembly.description}</CardDescription>
                )}
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="space-y-1 text-xs text-muted-foreground">
                  <p className="inline-flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(assembly.scheduledAt).toLocaleString()}
                  </p>
                  {assembly.location && (
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {assembly.location}
                    </p>
                  )}
                </div>

                <div className="rounded-lg bg-secondary/70 p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      Quórum: {assembly.quorum.attendeesCount} / {assembly.quorum.quorumRequiredCount}{' '}
                      ({assembly.quorum.quorumPercentage}%)
                    </span>
                    <Badge variant={assembly.quorum.quorumReached ? 'success' : 'outline'}>
                      {assembly.quorum.quorumReached ? 'Alcanzado' : 'Pendiente'}
                    </Badge>
                  </div>
                </div>

                <Button asChild variant="outline" className="w-full">
                  <Link to={`/app/assemblies/${assembly.id}`}>
                    Abrir sala en vivo
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
