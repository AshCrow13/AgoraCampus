import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CreateOrganizationInput,
  createOrganizationSchema,
  IDENTIFIER_TYPES,
} from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, createOrganization, fetchAllOrganizations } from '@/lib/api';

export function SuperAdminOrgsPage() {
  const { setActiveOrgId } = useAuth();
  const queryClient = useQueryClient();
  const [domainsRaw, setDomainsRaw] = useState('universidad.edu');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const orgsQuery = useQuery({
    queryKey: ['superadmin-organizations'],
    queryFn: fetchAllOrganizations,
  });

  const form = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      slug: '',
      name: '',
      shortName: '',
      allowedDomains: [],
      identifierType: 'RUT',
      identifierLabel: 'RUT',
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f766e',
    },
  });

  const createMutation = useMutation({
    mutationFn: (values: CreateOrganizationInput) =>
      createOrganization({
        ...values,
        allowedDomains: domainsRaw
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
      }),
    onSuccess: async (created) => {
      form.reset();
      setErrorMsg(null);
      setActiveOrgId(created.id);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-organizations'] });
    },
    onError: (error) => {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'No se pudo crear la organización.',
      );
    },
  });

  const orgs = orgsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Organizaciones SaaS</h1>
        <p className="text-sm text-muted-foreground">
          Administración global de Centros de Estudiantes (solo <code>SUPER_ADMIN</code>).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" />
            Crear nuevo Centro de Estudiantes
          </CardTitle>
          <CardDescription>Provisiona un nuevo tenant aislado en la plataforma.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => void form.handleSubmit((v) => createMutation.mutate(v))(e)}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="slug">Slug único</Label>
              <Input id="slug" placeholder="cee-derecho-uch" {...form.register('slug')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="name">Nombre oficial</Label>
              <Input
                id="name"
                placeholder="Centro de Estudiantes de Derecho"
                {...form.register('name')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shortName">Nombre corto</Label>
              <Input id="shortName" placeholder="CEE Derecho" {...form.register('shortName')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="domains">Dominios permitidos (coma)</Label>
              <Input
                id="domains"
                value={domainsRaw}
                onChange={(e) => setDomainsRaw(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="identifierType">Tipo identificador</Label>
              <Select id="identifierType" {...form.register('identifierType')}>
                {IDENTIFIER_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="identifierLabel">Etiqueta identificador</Label>
              <Input id="identifierLabel" {...form.register('identifierLabel')} />
            </div>

            <div className="sm:col-span-2">
              {errorMsg && <p className="mb-2 text-xs text-destructive">{errorMsg}</p>}
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending ? 'Creando...' : 'Crear organización'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {orgs.map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-primary" />
                  {org.name}
                </CardTitle>
                <Badge variant={org.isActive ? 'success' : 'secondary'}>
                  {org.isActive ? 'Activo' : 'Inactivo'}
                </Badge>
              </div>
              <CardDescription className="font-mono text-xs">{org.slug}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Carreras: {org.counts?.careers ?? org.careers.length} · Miembros:{' '}
                {org.counts?.memberships ?? 0}
              </span>
              <Button variant="outline" size="sm" onClick={() => setActiveOrgId(org.id)}>
                Inspeccionar tenant
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
