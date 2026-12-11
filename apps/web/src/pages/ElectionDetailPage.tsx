import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Play,
  SearchCheck,
  ShieldCheck,
  Vote,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import {
  ApiError,
  castVote,
  closeElection,
  downloadElectionMinutesPdf,
  fetchElectionDetail,
  openElection,
  verifyElectionReceipt,
} from '@/lib/api';

export function ElectionDetailPage() {
  const { electionId } = useParams<{ electionId: string }>();
  const { activeOrgId, activeMembership, effectiveRole } = useAuth();
  const queryClient = useQueryClient();

  const [selectedOptionId, setSelectedOptionId] = useState<string>('');
  const [confirmingVote, setConfirmingVote] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    receiptCode: string;
    castAt: string | null;
  } | null>(null);

  const canManage = effectiveRole === 'ORG_ADMIN' || effectiveRole === 'SUPER_ADMIN';

  const detailQuery = useQuery({
    queryKey: ['election-detail', activeOrgId, electionId],
    queryFn: () => fetchElectionDetail(activeOrgId!, electionId!),
    enabled: Boolean(activeOrgId && electionId),
    refetchInterval: (query) =>
      query.state.data?.status === 'CLOSED' || query.state.data?.status === 'CANCELLED'
        ? false
        : 5_000,
  });

  const invalidateElection = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['election-detail', activeOrgId, electionId] }),
      queryClient.invalidateQueries({ queryKey: ['elections', activeOrgId] }),
    ]);
  };

  const openMutation = useMutation({
    mutationFn: () => openElection(activeOrgId!, electionId!),
    onSuccess: async () => {
      setActionError(null);
      await invalidateElection();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo abrir la votación.'),
  });

  const closeMutation = useMutation({
    mutationFn: () => closeElection(activeOrgId!, electionId!),
    onSuccess: async () => {
      setActionError(null);
      setConfirmingClose(false);
      await invalidateElection();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo cerrar la votación.'),
  });

  const voteMutation = useMutation({
    mutationFn: () => castVote(activeOrgId!, electionId!, selectedOptionId),
    onSuccess: async () => {
      setActionError(null);
      setConfirmingVote(false);
      await invalidateElection();
    },
    onError: (err) =>
      setActionError(err instanceof ApiError ? err.message : 'No se pudo registrar tu voto.'),
  });

  const verifyMutation = useMutation({
    mutationFn: () => verifyElectionReceipt(activeOrgId!, electionId!, verifyCode),
    onSuccess: (res) => {
      setVerifyResult({
        verified: res.verified,
        receiptCode: res.receiptCode,
        castAt: res.castAt,
      });
    },
  });

  const handleDownloadMinutes = async () => {
    setActionError(null);
    try {
      const file = await downloadElectionMinutesPdf(activeOrgId!, electionId!);
      const url = URL.createObjectURL(file.blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = file.filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'No se pudo descargar el acta oficial.',
      );
    }
  };

  const election = detailQuery.data;

  if (detailQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Cargando detalles de la votación...</p>;
  }

  if (!election) {
    return (
      <div className="space-y-4">
        <Link to="/app/elections" className="inline-flex items-center gap-1.5 text-sm text-primary">
          <ArrowLeft className="h-4 w-4" />
          Volver a votaciones
        </Link>
        <p className="text-sm text-destructive">No se encontró la votación solicitada.</p>
      </div>
    );
  }

  const nowMs = Date.now();
  const startsAtMs = new Date(election.startsAt).getTime();
  const endsAtMs = new Date(election.endsAt).getTime();
  const notStartedYet = election.status === 'OPEN' && nowMs < startsAtMs;
  const canVote =
    election.status === 'OPEN' &&
    Boolean(activeMembership) &&
    !election.hasVoted &&
    nowMs >= startsAtMs &&
    nowMs < endsAtMs;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            to="/app/elections"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Volver al listado de votaciones
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{election.title}</h1>
            <Badge variant={election.status === 'OPEN' ? 'success' : 'secondary'}>
              {election.status}
            </Badge>
          </div>
          {election.description && (
            <p className="text-sm text-muted-foreground">{election.description}</p>
          )}
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            {election.status === 'DRAFT' && (
              <Button onClick={() => openMutation.mutate()} disabled={openMutation.isPending}>
                <Play className="h-4 w-4" />
                {openMutation.isPending ? 'Abriendo...' : 'Abrir y programar cierre BullMQ'}
              </Button>
            )}

            {election.status === 'OPEN' && !confirmingClose && (
              <Button
                variant="outline"
                onClick={() => setConfirmingClose(true)}
                disabled={closeMutation.isPending}
              >
                <Lock className="h-4 w-4" />
                Cerrar ahora y emitir Acta PDF
              </Button>
            )}

            {election.status === 'OPEN' && confirmingClose && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5">
                <span className="text-xs font-medium text-amber-900">
                  Esta acción cierra la urna definitivamente:
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => closeMutation.mutate()}
                  disabled={closeMutation.isPending}
                >
                  {closeMutation.isPending ? 'Cerrando...' : 'Confirmar cierre definitivo'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setConfirmingClose(false)}
                  disabled={closeMutation.isPending}
                >
                  Cancelar
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {actionError && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {actionError}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Vote className="h-5 w-5 text-primary" />
                {election.status === 'CLOSED' ? 'Escrutinio Oficial' : 'Urna de Voto Secreto'}
              </CardTitle>
              <CardDescription>
                Ventana: {new Date(election.startsAt).toLocaleString()} →{' '}
                {new Date(election.endsAt).toLocaleString()}
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              {notStartedYet && (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  La votación se habilitará el{' '}
                  <strong>{new Date(election.startsAt).toLocaleString()}</strong>.
                </p>
              )}

              {election.status === 'OPEN' && canVote && (
                <>
                  <div className="space-y-2">
                    {election.options.map((option) => {
                      const active = selectedOptionId === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            setSelectedOptionId(option.id);
                            setConfirmingVote(false);
                          }}
                          className={`w-full rounded-xl border p-4 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                              : 'hover:border-primary/40'
                          }`}
                        >
                          <p className="text-sm font-semibold">{option.label}</p>
                          {option.description && (
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {option.description}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {!confirmingVote ? (
                    <Button
                      className="w-full"
                      disabled={!selectedOptionId || voteMutation.isPending}
                      onClick={() => setConfirmingVote(true)}
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Confirmar y emitir voto secreto
                    </Button>
                  ) : (
                    <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                      <p className="text-xs text-foreground">
                        Estás por emitir un voto secreto definitivo por{' '}
                        <strong>
                          {election.options.find((opt) => opt.id === selectedOptionId)?.label}
                        </strong>
                        . Esta acción no se puede deshacer.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          className="flex-1"
                          disabled={voteMutation.isPending}
                          onClick={() => voteMutation.mutate()}
                        >
                          <ShieldCheck className="h-4 w-4" />
                          {voteMutation.isPending
                            ? 'Registrando voto secreto...'
                            : 'Sí, emitir voto definitivo'}
                        </Button>
                        <Button
                          variant="outline"
                          disabled={voteMutation.isPending}
                          onClick={() => setConfirmingVote(false)}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}
                </>
              )}

              {election.status === 'OPEN' && !activeMembership && (
                <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                  Estás visualizando esta votación como <code>SUPER_ADMIN</code> sin membresía
                  directa en el padrón de este CEE.
                </p>
              )}

              {election.myReceipt && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    Voto registrado exitosamente
                  </div>
                  <p className="mt-1 text-xs">
                    Tu participación quedó acreditada sin vincular tu identidad a la preferencia
                    elegida.
                  </p>
                  <p className="mt-2 rounded bg-white/80 px-3 py-1.5 font-mono text-sm font-bold">
                    {election.myReceipt.receiptCode}
                  </p>
                </div>
              )}

              {election.status === 'CLOSED' && election.results && (
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Comprobantes</p>
                      <p className="text-xl font-semibold">{election.results.totalReceipts}</p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Votos en Urna</p>
                      <p className="text-xl font-semibold">{election.results.totalBallots}</p>
                    </div>
                    <div className="rounded-lg border p-3">
                      <p className="text-xs text-muted-foreground">Cuadratura</p>
                      <Badge
                        variant={election.results.integrityVerified ? 'success' : 'destructive'}
                      >
                        {election.results.integrityVerified ? 'Verificada' : 'Discrepancia'}
                      </Badge>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {election.results.options.map((opt) => (
                      <div key={opt.optionId} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium">{opt.label}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {opt.votes} votos ({opt.percentage.toFixed(1)}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${opt.percentage}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6 lg:col-span-5">
          {election.status === 'CLOSED' && election.tallySha256 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="h-5 w-5 text-primary" />
                  Acta Oficial PDF (S3 / MinIO)
                </CardTitle>
                <CardDescription>
                  Generada al cierre con huella criptográfica SHA-256 para verificación de
                  integridad.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg bg-secondary/70 p-3">
                  <p className="text-[11px] font-medium uppercase text-muted-foreground">
                    SHA-256 del Acta
                  </p>
                  <p className="mt-1 break-all font-mono text-xs">{election.tallySha256}</p>
                </div>

                <Button className="w-full" onClick={() => void handleDownloadMinutes()}>
                  <Download className="h-4 w-4" />
                  Descargar Acta Oficial (PDF)
                </Button>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <SearchCheck className="h-5 w-5 text-primary" />
                Verificar Comprobante
              </CardTitle>
              <CardDescription>
                Comprueba que un código <code>AG-XXXX-XXXX-XXXX</code> fue emitido en esta elección.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="AG-1A2B-3C4D-5E6F"
                  value={verifyCode}
                  onChange={(e) => setVerifyCode(e.target.value)}
                />
                <Button
                  variant="outline"
                  disabled={!verifyCode.trim() || verifyMutation.isPending}
                  onClick={() => verifyMutation.mutate()}
                >
                  Verificar
                </Button>
              </div>

              {verifyResult && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    verifyResult.verified
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {verifyResult.verified
                    ? `Comprobante ${verifyResult.receiptCode} válido (emitido el ${new Date(verifyResult.castAt!).toLocaleString()}).`
                    : `No se encontró el comprobante ${verifyResult.receiptCode} en esta votación.`}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
