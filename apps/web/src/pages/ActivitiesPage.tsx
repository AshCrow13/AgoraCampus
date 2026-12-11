import { type CreateActivityInput } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, MapPin, Plus, Users } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiError,
  createActivity,
  fetchActivities,
  registerForActivity,
  unregisterFromActivity,
} from '@/lib/api';

function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ActivitiesPage() {
  const { activeOrgId, activeMembership, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const canManage =
    effectiveRole === 'ORG_ADMIN' || effectiveRole === 'VOCALIA' || effectiveRole === 'SUPER_ADMIN';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [category, setCategory] = useState('ACADEMICO');
  const [capacity, setCapacity] = useState('30');
  const [startsAtLocal, setStartsAtLocal] = useState(() =>
    toLocalInput(new Date(Date.now() + 24 * 60 * 60 * 1000)),
  );
  const [endsAtLocal, setEndsAtLocal] = useState(() =>
    toLocalInput(new Date(Date.now() + 26 * 60 * 60 * 1000)),
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activitiesQuery = useQuery({
    queryKey: ['activities', activeOrgId],
    queryFn: () => fetchActivities(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['activities', activeOrgId] });

  const createMutation = useMutation({
    mutationFn: (payload: CreateActivityInput) => createActivity(activeOrgId!, payload),
    onSuccess: async () => {
      setTitle('');
      setDescription('');
      setLocation('');
      setErrorMsg(null);
      await invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo crear la actividad.'),
  });

  const registerMutation = useMutation({
    mutationFn: (activityId: string) => registerForActivity(activeOrgId!, activityId),
    onSuccess: async () => {
      setErrorMsg(null);
      await invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo completar la inscripción.'),
  });

  const unregisterMutation = useMutation({
    mutationFn: (activityId: string) => unregisterFromActivity(activeOrgId!, activityId),
    onSuccess: async () => {
      setErrorMsg(null);
      await invalidate();
    },
    onError: (err) =>
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo cancelar la inscripción.'),
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const start = new Date(startsAtLocal);
    const end = new Date(endsAtLocal);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setErrorMsg('Fechas inválidas.');
      return;
    }

    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      category: category.trim() || 'GENERAL',
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      capacity: capacity.trim() ? Number(capacity) : null,
    });
  };

  const activities = activitiesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Actividades y Talleres</h1>
        <p className="text-sm text-muted-foreground">
          Agenda estudiantil del CEE con control atómico de cupos e inscripciones.
        </p>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" />
              Publicar actividad
            </CardTitle>
            <CardDescription>Disponible para ORG_ADMIN, VOCALIA y SUPER_ADMIN.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="actTitle">Título</Label>
                <Input
                  id="actTitle"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Jornada de Bienvenida"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="actCategory">Categoría</Label>
                  <Input
                    id="actCategory"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="actCapacity">Cupos (opcional)</Label>
                  <Input
                    id="actCapacity"
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="actStart">Inicio</Label>
                <Input
                  id="actStart"
                  type="datetime-local"
                  value={startsAtLocal}
                  onChange={(e) => setStartsAtLocal(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="actEnd">Término</Label>
                <Input
                  id="actEnd"
                  type="datetime-local"
                  value={endsAtLocal}
                  onChange={(e) => setEndsAtLocal(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="actLocation">Lugar</Label>
                <Input
                  id="actLocation"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Auditorio / Sala"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="actDesc">Descripción</Label>
                <Input
                  id="actDesc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Detalles de la actividad..."
                />
              </div>

              <div className="sm:col-span-2">
                <Button type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Publicando...' : 'Publicar actividad'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {activities.map((activity) => (
          <Card key={activity.id} className="flex flex-col justify-between">
            <CardHeader className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary">{activity.category}</Badge>
                {activity.isRegistered && (
                  <Badge variant="success" className="gap-1">
                    <CheckCircle2 className="h-3 w-3" />
                    Inscrito
                  </Badge>
                )}
              </div>
              <CardTitle className="flex items-start gap-2 text-lg">
                <CalendarDays className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <span>{activity.title}</span>
              </CardTitle>
              {activity.description && <CardDescription>{activity.description}</CardDescription>}
            </CardHeader>

            <CardContent className="space-y-3">
              <div className="space-y-1 text-xs text-muted-foreground">
                <p>
                  {new Date(activity.startsAt).toLocaleString()} →{' '}
                  {new Date(activity.endsAt).toLocaleTimeString()}
                </p>
                {activity.location && (
                  <p className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {activity.location}
                  </p>
                )}
                <p className="flex items-center gap-1 font-medium text-foreground">
                  <Users className="h-3.5 w-3.5 text-primary" />
                  {activity.registrationsCount} inscritos
                  {activity.capacity !== null
                    ? ` · ${activity.remainingSpots} cupos disponibles`
                    : ' · Sin límite de cupo'}
                </p>
              </div>

              {activeMembership && activity.status === 'PUBLISHED' && (
                <div>
                  {activity.isRegistered ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={unregisterMutation.isPending}
                      onClick={() => unregisterMutation.mutate(activity.id)}
                    >
                      Cancelar inscripción
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="w-full"
                      disabled={registerMutation.isPending || activity.remainingSpots === 0}
                      onClick={() => registerMutation.mutate(activity.id)}
                    >
                      {activity.remainingSpots === 0 ? 'Cupos agotados' : 'Inscribirme'}
                    </Button>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
