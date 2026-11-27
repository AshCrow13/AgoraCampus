import { IDENTIFIER_TYPES, type IdentifierType } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Settings } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, fetchOrganizationDetail, updateOrganization } from '@/lib/api';

export function OrgSettingsPage() {
  const { activeOrgId, refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const orgQuery = useQuery({
    queryKey: ['organization-detail', activeOrgId],
    queryFn: () => fetchOrganizationDetail(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [domainsText, setDomainsText] = useState('');
  const [identifierType, setIdentifierType] = useState<IdentifierType>('RUT');
  const [identifierLabel, setIdentifierLabel] = useState('RUT');
  const [primaryColor, setPrimaryColor] = useState('#1e3a8a');
  const [secondaryColor, setSecondaryColor] = useState('#0f766e');
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const org = orgQuery.data;
    if (!org) return;
    setName(org.name);
    setShortName(org.shortName ?? '');
    setDomainsText(org.allowedDomains.join(', '));
    setIdentifierType(org.identifierType);
    setIdentifierLabel(org.identifierLabel);
    setPrimaryColor(org.branding.primaryColor);
    setSecondaryColor(org.branding.secondaryColor);
  }, [orgQuery.data]);

  const mutation = useMutation({
    mutationFn: () =>
      updateOrganization(activeOrgId!, {
        name,
        shortName: shortName || undefined,
        allowedDomains: domainsText
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
        identifierType,
        identifierLabel,
        primaryColor,
        secondaryColor,
      }),
    onSuccess: async () => {
      setFeedback('Configuración actualizada correctamente.');
      await queryClient.invalidateQueries({ queryKey: ['organization-detail', activeOrgId] });
      await refreshUser();
    },
    onError: (error) => {
      setFeedback(error instanceof ApiError ? error.message : 'Error al guardar configuración.');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Configuración del CEE</h1>
        <p className="text-sm text-muted-foreground">
          Personaliza branding, dominios institucionales permitidos y formato del identificador.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Settings className="h-4 w-4 text-primary" />
            Identidad y Reglas de Admisión
          </CardTitle>
          <CardDescription>Solo accesible para ORG_ADMIN o SUPER_ADMIN.</CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="orgName">Nombre completo</Label>
              <Input id="orgName" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="shortName">Nombre corto</Label>
              <Input
                id="shortName"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="allowedDomains">Dominios permitidos (separados por coma)</Label>
            <Input
              id="allowedDomains"
              value={domainsText}
              onChange={(e) => setDomainsText(e.target.value)}
              placeholder="alumnos.uach.cl, uach.cl"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="identifierType">Tipo de identificador</Label>
              <Select
                id="identifierType"
                value={identifierType}
                onChange={(e) => setIdentifierType(e.target.value as IdentifierType)}
              >
                {IDENTIFIER_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="identifierLabel">Etiqueta visible</Label>
              <Input
                id="identifierLabel"
                value={identifierLabel}
                onChange={(e) => setIdentifierLabel(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="primaryColor">Color primario (HEX)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="primaryColor"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
                <span
                  className="h-9 w-9 shrink-0 rounded-md border"
                  style={{ backgroundColor: primaryColor }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="secondaryColor">Color secundario (HEX)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="secondaryColor"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                />
                <span
                  className="h-9 w-9 shrink-0 rounded-md border"
                  style={{ backgroundColor: secondaryColor }}
                />
              </div>
            </div>
          </div>

          {feedback && <p className="text-xs text-muted-foreground">{feedback}</p>}

          <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>
            {mutation.isPending ? 'Guardando...' : 'Guardar cambios'}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
