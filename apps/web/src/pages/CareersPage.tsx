import { zodResolver } from '@hookform/resolvers/zod';
import { type CareerSummary, type CreateCareerInput, createCareerSchema } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GraduationCap, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, createCareer, fetchOrganizationDetail, updateCareer } from '@/lib/api';

export function CareersPage() {
  const { activeOrgId, effectiveRole } = useAuth();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canManage = effectiveRole === 'ORG_ADMIN' || effectiveRole === 'SUPER_ADMIN';

  const orgQuery = useQuery({
    queryKey: ['organization-detail', activeOrgId],
    queryFn: () => fetchOrganizationDetail(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const form = useForm<CreateCareerInput>({
    resolver: zodResolver(createCareerSchema),
    defaultValues: {
      code: '',
      name: '',
    },
  });

  const createMutation = useMutation({
    mutationFn: (input: CreateCareerInput) => createCareer(activeOrgId!, input),
    onSuccess: async () => {
      form.reset();
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['organization-detail', activeOrgId] });
    },
    onError: (error) => {
      setErrorMsg(error instanceof ApiError ? error.message : 'No se pudo crear la carrera.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (career: CareerSummary) =>
      updateCareer(activeOrgId!, career.id, { isActive: !career.isActive }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['organization-detail', activeOrgId] });
    },
  });

  const careers = orgQuery.data?.careers ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Carreras del CEE</h1>
        <p className="text-sm text-muted-foreground">
          Catálogo dinámico de carreras pertenecientes a la organización seleccionada.
        </p>
      </div>

      {canManage && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="h-4 w-4 text-primary" />
              Nueva carrera
            </CardTitle>
            <CardDescription>Disponible solo para ORG_ADMIN y SUPER_ADMIN.</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => void form.handleSubmit((v) => createMutation.mutate(v))(e)}
              className="grid gap-4 sm:grid-cols-[160px_1fr_auto] sm:items-end"
            >
              <div className="space-y-1.5">
                <Label htmlFor="code">Código</Label>
                <Input id="code" placeholder="ICI" {...form.register('code')} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="name">Nombre de la carrera</Label>
                <Input
                  id="name"
                  placeholder="Ingeniería Civil en Informática"
                  {...form.register('name')}
                />
              </div>

              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Guardando...' : 'Agregar'}
              </Button>
            </form>
            {errorMsg && <p className="mt-2 text-xs text-destructive">{errorMsg}</p>}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <GraduationCap className="h-4 w-4 text-primary" />
            Listado ({careers.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {careers.map((career) => (
            <div
              key={career.id}
              className="flex items-center justify-between rounded-lg border px-4 py-3"
            >
              <div>
                <p className="text-sm font-medium">
                  <span className="mr-2 font-mono text-xs text-primary">{career.code}</span>
                  {career.name}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={career.isActive ? 'success' : 'secondary'}>
                  {career.isActive ? 'Activa' : 'Inactiva'}
                </Badge>
                {canManage && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleMutation.mutate(career)}
                    disabled={toggleMutation.isPending}
                  >
                    {career.isActive ? 'Desactivar' : 'Activar'}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
