import { ORG_ROLES, type OrgRole } from '@agora/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Users } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError, fetchMembers, updateMembership } from '@/lib/api';

export function MembersPage() {
  const { activeOrgId, effectiveRole } = useAuth();
  const queryClient = useQueryClient();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canEditRoles = effectiveRole === 'ORG_ADMIN' || effectiveRole === 'SUPER_ADMIN';

  const membersQuery = useQuery({
    queryKey: ['organization-members', activeOrgId],
    queryFn: () => fetchMembers(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const roleMutation = useMutation({
    mutationFn: ({ membershipId, role }: { membershipId: string; role: OrgRole }) =>
      updateMembership(activeOrgId!, membershipId, { role }),
    onSuccess: async () => {
      setErrorMsg(null);
      await queryClient.invalidateQueries({ queryKey: ['organization-members', activeOrgId] });
    },
    onError: (error) => {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'No se pudo actualizar la membresía.',
      );
    },
  });

  const members = membersQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Miembros y Padrón</h1>
        <p className="text-sm text-muted-foreground">
          {canEditRoles
            ? 'Gestiona los roles por organización (ORG_ADMIN, VOCALIA, STUDENT).'
            : 'Vista de consulta del padrón habilitada para VOCALIA.'}
        </p>
      </div>

      {errorMsg && (
        <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {errorMsg}
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-primary" />
            Integrantes ({members.length})
          </CardTitle>
          <CardDescription>
            Cada usuario mantiene su rol aislado dentro de esta organización.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {members.map((member) => (
            <div
              key={member.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-lg border px-4 py-3"
            >
              <div className="space-y-0.5">
                <p className="text-sm font-medium">
                  {member.firstName} {member.lastName}
                </p>
                <p className="text-xs text-muted-foreground">
                  <span className="font-mono">{member.email}</span>
                  {member.studentIdentifier ? ` · ID: ${member.studentIdentifier}` : ''}
                  {member.career ? ` · ${member.career.code}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {canEditRoles ? (
                  <Select
                    className="w-40"
                    value={member.role}
                    disabled={roleMutation.isPending}
                    onChange={(e) =>
                      roleMutation.mutate({
                        membershipId: member.id,
                        role: e.target.value as OrgRole,
                      })
                    }
                    aria-label={`Rol de ${member.firstName} ${member.lastName}`}
                  >
                    {ORG_ROLES.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </Select>
                ) : (
                  <Badge variant="secondary">{member.role}</Badge>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
