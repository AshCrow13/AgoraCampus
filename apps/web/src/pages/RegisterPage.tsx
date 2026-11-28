import { zodResolver } from '@hookform/resolvers/zod';
import { type RegisterInput, registerSchema } from '@agora/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, fetchPublicOrganizations } from '@/lib/api';

export function RegisterPage() {
  const { user, isInitializing, register } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const orgsQuery = useQuery({
    queryKey: ['public-organizations'],
    queryFn: fetchPublicOrganizations,
  });

  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      organizationSlug: '',
      email: '',
      password: '',
      firstName: '',
      lastName: '',
      careerId: '',
      studentIdentifier: '',
    },
  });

  const organizations = useMemo(() => orgsQuery.data ?? [], [orgsQuery.data]);
  const selectedSlug = form.watch('organizationSlug');
  const selectedOrg = organizations.find((org) => org.slug === selectedSlug) ?? organizations[0];

  useEffect(() => {
    if (!selectedSlug && organizations[0]) {
      form.setValue('organizationSlug', organizations[0].slug);
    }
  }, [selectedSlug, organizations, form]);

  if (!isInitializing && user) {
    return <Navigate to="/app" replace />;
  }

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      await register({
        ...values,
        careerId: values.careerId || undefined,
        studentIdentifier: values.studentIdentifier?.trim() || undefined,
      });
      navigate('/app', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'No fue posible completar el registro.',
      );
    }
  };

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto max-w-xl space-y-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al inicio de sesión
        </Link>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-primary" />
                Registro de Estudiante
              </CardTitle>
              <Badge variant="secondary">Multi-Tenant</Badge>
            </div>
            <CardDescription>
              Selecciona tu Centro de Estudiantes. Validaremos el dominio de tu correo institucional
              automáticamente.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="organizationSlug">Centro de Estudiantes (CEE)</Label>
                <Select
                  id="organizationSlug"
                  {...form.register('organizationSlug', {
                    onChange: () => form.setValue('careerId', ''),
                  })}
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.slug}>
                      {org.name}
                    </option>
                  ))}
                </Select>
                {selectedOrg && (
                  <p className="text-xs text-muted-foreground">
                    Dominios permitidos:{' '}
                    <span className="font-mono">
                      {selectedOrg.allowedDomains.length > 0
                        ? selectedOrg.allowedDomains.map((d) => `@${d}`).join(', ')
                        : 'Cualquier dominio'}
                    </span>
                  </p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="firstName">Nombre</Label>
                  <Input id="firstName" placeholder="Lucas" {...form.register('firstName')} />
                  {form.formState.errors.firstName && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.firstName.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lastName">Apellido</Label>
                  <Input id="lastName" placeholder="Valdivia" {...form.register('lastName')} />
                  {form.formState.errors.lastName && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.lastName.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="email">Correo institucional</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={
                    selectedOrg?.allowedDomains[0]
                      ? `estudiante@${selectedOrg.allowedDomains[0]}`
                      : 'estudiante@universidad.edu'
                  }
                  {...form.register('email')}
                />
                {form.formState.errors.email && (
                  <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="studentIdentifier">
                    {selectedOrg?.identifierLabel ?? 'Identificador'} (opcional)
                  </Label>
                  <Input
                    id="studentIdentifier"
                    placeholder={
                      selectedOrg?.identifierType === 'MATRICULA' ? 'MED-2026-001' : '21.345.678-9'
                    }
                    {...form.register('studentIdentifier')}
                  />
                  {form.formState.errors.studentIdentifier && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.studentIdentifier.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="careerId">Carrera</Label>
                  <Select id="careerId" {...form.register('careerId')}>
                    <option value="">Selecciona tu carrera (opcional)</option>
                    {(selectedOrg?.careers ?? []).map((career) => (
                      <option key={career.id} value={career.id}>
                        {career.code} — {career.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Contraseña</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Mínimo 8 caracteres"
                  {...form.register('password')}
                />
                {form.formState.errors.password && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>

              {serverError && (
                <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {serverError}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? 'Creando cuenta...' : 'Crear cuenta estudiantil'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
