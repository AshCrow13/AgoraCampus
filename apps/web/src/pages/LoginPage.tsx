import { zodResolver } from '@hookform/resolvers/zod';
import { type DemoAccount, type LoginInput, loginSchema } from '@agora/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, KeyRound, LogIn, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, fetchDemoAccounts } from '@/lib/api';

export function LoginPage() {
  const { user, isInitializing, login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [demoLoadingEmail, setDemoLoadingEmail] = useState<string | null>(null);

  const demoQuery = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: fetchDemoAccounts,
    retry: false,
  });

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  if (!isInitializing && user) {
    return <Navigate to="/app" replace />;
  }

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      await login(values);
      navigate('/app', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError ? error.message : 'No fue posible iniciar sesión.',
      );
    }
  };

  const handleDemoLogin = async (account: DemoAccount) => {
    setServerError(null);
    setDemoLoadingEmail(account.email);
    try {
      await login({ email: account.email, password: account.password });
      navigate('/app', { replace: true });
    } catch (error) {
      setServerError(
        error instanceof ApiError
          ? error.message
          : 'No se pudo iniciar sesión Demo. Verifica que la BD y el seed estén activos.',
      );
    } finally {
      setDemoLoadingEmail(null);
    }
  };

  const demoAccounts = demoQuery.data?.enabled ? demoQuery.data.accounts : [];

  return (
    <div className="min-h-screen bg-background px-4 py-10">
      <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary font-bold text-primary-foreground shadow-xs">
              AC
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-semibold tracking-tight">Agora Campus</h1>
                <Badge variant="secondary">Hito 1 · Multi-Tenant</Badge>
              </div>
              <p className="text-xs text-muted-foreground">
                Gestión SaaS para Centros de Estudiantes
              </p>
            </div>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <LogIn className="h-5 w-5 text-primary" />
                Iniciar sesión
              </CardTitle>
              <CardDescription>
                Access JWT en memoria + Refresh Token rotativo en cookie <code>HttpOnly</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={(e) => void form.handleSubmit(onSubmit)(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email">Correo institucional</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="nombre@alumnos.uach.cl"
                    {...form.register('email')}
                  />
                  {form.formState.errors.email && (
                    <p className="text-xs text-destructive">
                      {form.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Contraseña</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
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

                <Button
                  type="submit"
                  className="w-full"
                  disabled={form.formState.isSubmitting || demoLoadingEmail !== null}
                >
                  {form.formState.isSubmitting ? 'Ingresando...' : 'Ingresar a mi CEE'}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <Separator />

              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>¿Aún no tienes cuenta?</span>
                <Link to="/register" className="font-medium text-primary hover:underline">
                  Registrarme en un CEE
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary" />
                Acceso Rápido Demo (2 CEE + Super Admin)
              </CardTitle>
              <CardDescription>
                Prueba al instante el aislamiento multi-tenant y el control por roles (RBAC) con las
                cuentas generadas por <code>pnpm db:seed</code>.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {demoQuery.isLoading && (
                <p className="text-sm text-muted-foreground">Cargando cuentas Demo...</p>
              )}

              {demoQuery.isError && (
                <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                  No se pudo consultar <code>/api/v1/auth/demo-accounts</code>. Asegúrate de que el
                  backend esté encendido.
                </p>
              )}

              {!demoQuery.isLoading && !demoQuery.isError && demoAccounts.length === 0 && (
                <p className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">
                  El modo Demo está deshabilitado en este entorno.
                </p>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                {demoAccounts.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    disabled={demoLoadingEmail !== null}
                    onClick={() => void handleDemoLogin(account)}
                    className="group flex flex-col justify-between rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/50 hover:shadow-xs disabled:opacity-60 cursor-pointer"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: account.primaryColor }}
                        />
                        <Badge variant="outline">{account.roleLabel}</Badge>
                      </div>
                      <div>
                        <p className="text-sm font-semibold group-hover:text-primary">
                          {account.label}
                        </p>
                        <p className="text-xs text-muted-foreground">{account.organizationName}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{account.description}</p>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                      <span className="truncate font-mono">{account.email}</span>
                      <span className="inline-flex items-center gap-1 font-medium text-primary">
                        <KeyRound className="h-3 w-3" />
                        {demoLoadingEmail === account.email ? 'Entrando...' : 'Entrar'}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
