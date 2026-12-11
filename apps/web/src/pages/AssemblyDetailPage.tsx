import type { QuorumSnapshot } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Lock,
  Play,
  QrCode,
  Radio,
  ScanLine,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import {
  API_BASE_URL,
  ApiError,
  checkInAssembly,
  closeAssembly,
  fetchAssemblyDetail,
  fetchAssemblyQrToken,
  getAccessToken,
  openAssembly,
  refreshSession,
} from '@/lib/api';

export function AssemblyDetailPage() {
  const { assemblyId } = useParams<{ assemblyId: string }>();
  const [searchParams] = useSearchParams();
  const { activeOrgId, activeMembership, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const [liveQuorum, setLiveQuorum] = useState<QuorumSnapshot | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [tokenInput, setTokenInput] = useState(() => searchParams.get('token') ?? '');
  const [copiedToken, setCopiedToken] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const canManage =
    effectiveRole === 'ORG_ADMIN' || effectiveRole === 'VOCALIA' || effectiveRole === 'SUPER_ADMIN';

  const detailQuery = useQuery({
    queryKey: ['assembly-detail', activeOrgId, assemblyId],
    queryFn: () => fetchAssemblyDetail(activeOrgId!, assemblyId!),
    enabled: Boolean(activeOrgId && assemblyId),
  });

  const assembly = detailQuery.data;
  const isOpen = (liveQuorum?.status ?? assembly?.status) === 'OPEN';

  const qrQuery = useQuery({
    queryKey: ['assembly-qr', activeOrgId, assemblyId],
    queryFn: () => fetchAssemblyQrToken(activeOrgId!, assemblyId!),
    enabled: Boolean(activeOrgId && assemblyId && canManage && isOpen),
    refetchInterval: 10_000,
  });

  const qrData = qrQuery.data;
  const refetchQr = qrQuery.refetch;

  useEffect(() => {
    if (!qrData) return;
    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((new Date(qrData.expiresAt).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      if (remaining === 0) {
        void refetchQr();
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [qrData, refetchQr]);

  useEffect(() => {
    if (!activeOrgId || !assemblyId) return;
    const token = getAccessToken();
    if (!token) return;

    let retryingAuth = false;

    const socket = io(`${API_BASE_URL || ''}/assemblies`, {
      auth: (cb) => cb({ token: getAccessToken() }),
      withCredentials: true,
    });

    socket.on('connect', () => {
      retryingAuth = false;
      setSocketConnected(true);
      socket.emit(
        'assembly:join',
        { organizationId: activeOrgId, assemblyId },
        (ack: { ok: boolean; quorum?: QuorumSnapshot }) => {
          if (ack?.ok && ack.quorum) {
            setLiveQuorum(ack.quorum);
          }
        },
      );
    });

    socket.on('connect_error', (err) => {
      setSocketConnected(false);
      if (err.message === 'Unauthorized' && !retryingAuth) {
        retryingAuth = true;
        void refreshSession().then((refreshed) => {
          if (refreshed?.accessToken) {
            socket.connect();
          }
        });
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('quorum:updated', (quorum: QuorumSnapshot) => {
      if (quorum.assemblyId === assemblyId) {
        setLiveQuorum(quorum);
        void queryClient.invalidateQueries({
          queryKey: ['assembly-detail', activeOrgId, assemblyId],
        });
      }
    });

    return () => {
      socket.emit('assembly:leave', { organizationId: activeOrgId, assemblyId });
      socket.disconnect();
      setSocketConnected(false);
    };
  }, [activeOrgId, assemblyId, queryClient]);

  const invalidateAssembly = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['assembly-detail', activeOrgId, assemblyId] }),
      queryClient.invalidateQueries({ queryKey: ['assemblies', activeOrgId] }),
    ]);
  };

  const openMutation = useMutation({
    mutationFn: () => openAssembly(activeOrgId!, assemblyId!),
    onSuccess: async (updated) => {
      setActionError(null);
      setLiveQuorum(updated.quorum);
      await invalidateAssembly();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo abrir la asamblea.'),
  });

  const closeMutation = useMutation({
    mutationFn: () => closeAssembly(activeOrgId!, assemblyId!),
    onSuccess: async (updated) => {
      setActionError(null);
      setLiveQuorum(updated.quorum);
      await invalidateAssembly();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo cerrar la asamblea.'),
  });

  const checkInMutation = useMutation({
    mutationFn: () => checkInAssembly(activeOrgId!, assemblyId!, tokenInput),
    onSuccess: async (res) => {
      setActionError(null);
      setTokenInput('');
      setLiveQuorum(res.quorum);
      await invalidateAssembly();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo validar el QR.'),
  });

  if (detailQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Cargando asamblea...</p>;
  }

  if (!assembly) {
    return (
      <div className="space-y-4">
        <Link
          to="/app/assemblies"
          className="inline-flex items-center gap-1.5 text-sm text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a asambleas
        </Link>
        <p className="text-sm text-destructive">No se encontró la asamblea solicitada.</p>
      </div>
    );
  }

  const quorum = liveQuorum ?? assembly.quorum;
  const qrCheckInUrl =
    qrQuery.data && typeof window !== 'undefined'
      ? `${window.location.origin}/app/assemblies/${assembly.id}?token=${encodeURIComponent(qrQuery.data.token)}`
      : (qrQuery.data?.token ?? '');

  const handleCopyToken = async () => {
    if (!qrQuery.data) return;
    await navigator.clipboard.writeText(qrQuery.data.token);
    setCopiedToken(true);
    setTimeout(() => setCopiedToken(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/app/assemblies"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver a asambleas
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{assembly.title}</h1>
            <Badge variant={quorum.status === 'OPEN' ? 'success' : 'secondary'}>
              {quorum.status}
            </Badge>
            <Badge variant={socketConnected ? 'success' : 'outline'} className="gap-1">
              <Radio className="h-3 w-3" />
              {socketConnected ? 'Socket.IO en vivo' : 'Conectando WS...'}
            </Badge>
          </div>
          {assembly.description && (
            <p className="text-sm text-muted-foreground">{assembly.description}</p>
          )}
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            {quorum.status === 'SCHEDULED' && (
              <Button onClick={() => openMutation.mutate()} disabled={openMutation.isPending}>
                <Play className="h-4 w-4" />
                Abrir asamblea
              </Button>
            )}
            {quorum.status === 'OPEN' && (
              <Button
                variant="outline"
                onClick={() => closeMutation.mutate()}
                disabled={closeMutation.isPending}
              >
                <Lock className="h-4 w-4" />
                Cerrar asamblea
              </Button>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {actionError}
        </p>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-5 w-5 text-primary" />
              Quórum en Tiempo Real
            </CardTitle>
            <CardDescription>
              Meta reglamentaria: {quorum.quorumPercentage}% del padrón activo (
              {quorum.quorumRequiredCount} de {quorum.eligibleVoters} miembros).
            </CardDescription>
          </div>
          <Badge variant={quorum.quorumReached ? 'success' : 'warning'}>
            {quorum.quorumReached ? 'Quórum Alcanzado' : 'Esperando Quórum'}
          </Badge>
        </CardHeader>

        <CardContent className="space-y-3">
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-bold">
              {quorum.attendeesCount}{' '}
              <span className="text-sm font-normal text-muted-foreground">
                / {quorum.eligibleVoters} miembros ({quorum.attendancePercentage.toFixed(1)}%)
              </span>
            </p>
          </div>

          <div className="relative h-3 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${Math.min(100, quorum.attendancePercentage)}%` }}
            />
          </div>

          {quorum.latestCheckIn && (
            <p className="text-xs text-muted-foreground">
              Último ingreso en vivo:{' '}
              <span className="font-medium text-foreground">{quorum.latestCheckIn.fullName}</span>
              {quorum.latestCheckIn.careerCode ? ` (${quorum.latestCheckIn.careerCode})` : ''}
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        {canManage && quorum.status === 'OPEN' && (
          <Card className="lg:col-span-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <QrCode className="h-5 w-5 text-primary" />
                Proyector QR Dinámico (HMAC-SHA256)
              </CardTitle>
              <CardDescription>
                Rota automáticamente cada {assembly.qrRotationSeconds}s (slot actual:{' '}
                <code>{qrQuery.data?.slot ?? '—'}</code> · expira en {secondsLeft}s).
              </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col items-center gap-4">
              {qrQuery.data ? (
                <>
                  <div className="rounded-xl border bg-white p-4 shadow-xs">
                    <QRCodeSVG value={qrCheckInUrl} size={200} />
                  </div>
                  <div className="w-full space-y-2">
                    <p className="break-all rounded-md bg-secondary/70 p-2.5 font-mono text-[11px]">
                      {qrQuery.data.token}
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => void handleCopyToken()}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {copiedToken ? 'Token copiado' : 'Copiar token HMAC vigente'}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">Generando código QR firmado...</p>
              )}
            </CardContent>
          </Card>
        )}

        <Card
          className={canManage && quorum.status === 'OPEN' ? 'lg:col-span-6' : 'lg:col-span-12'}
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ScanLine className="h-5 w-5 text-primary" />
              Registro de Asistencia
            </CardTitle>
            <CardDescription>
              Escanea el QR proyectado o pega el token rotativo vigente para acreditar tu ingreso.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {assembly.hasCheckedIn ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                <div className="flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Asistencia acreditada
                </div>
                <p className="mt-1 text-xs">
                  Tu asistencia quedó registrada el{' '}
                  {new Date(assembly.myCheckedInAt!).toLocaleString()}.
                </p>
              </div>
            ) : quorum.status !== 'OPEN' ? (
              <p className="text-sm text-muted-foreground">
                La asamblea debe estar abierta para registrar asistencia.
              </p>
            ) : !activeMembership ? (
              <p className="text-sm text-muted-foreground">
                El usuario <code>SUPER_ADMIN</code> sin membresía en este CEE solo supervisa el
                quórum.
              </p>
            ) : (
              <div className="space-y-3">
                <Input
                  placeholder="Pega aquí el token v1.<assemblyId>.<slot>.<hmac>"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                />
                <Button
                  className="w-full"
                  disabled={!tokenInput.trim() || checkInMutation.isPending}
                  onClick={() => checkInMutation.mutate()}
                >
                  {checkInMutation.isPending ? 'Verificando HMAC...' : 'Registrar asistencia'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {assembly.attendees && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Nómina de Asistentes ({assembly.attendees.length})
            </CardTitle>
            <CardDescription>Visible solo para ORG_ADMIN, VOCALIA y SUPER_ADMIN.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {assembly.attendees.map((att) => (
              <div
                key={att.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-sm"
              >
                <div>
                  <p className="font-medium">{att.fullName}</p>
                  <p className="text-xs text-muted-foreground">
                    {att.email}
                    {att.careerCode ? ` · ${att.careerCode}` : ''}
                    {att.studentIdentifier ? ` · ${att.studentIdentifier}` : ''}
                  </p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(att.checkedInAt).toLocaleTimeString()}
                </span>
              </div>
            ))}
            {assembly.attendees.length === 0 && (
              <p className="text-sm text-muted-foreground">Aún no hay asistencias registradas.</p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
