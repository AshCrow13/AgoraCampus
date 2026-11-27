import { useQuery } from '@tanstack/react-query';
import {
  Building2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  QrCode,
  Settings,
  Shield,
  Users,
  Vote,
} from 'lucide-react';
import { useEffect } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllOrganizations, fetchOrganizationDetail } from '@/lib/api';
import { cn } from '@/lib/utils';

export function AppLayout() {
  const { user, activeOrgId, setActiveOrgId, activeMembership, effectiveRole, logout } = useAuth();
  const navigate = useNavigate();

  const superAdminOrgsQuery = useQuery({
    queryKey: ['superadmin-organizations'],
    queryFn: fetchAllOrganizations,
    enabled: Boolean(user?.isSuperAdmin),
  });

  useEffect(() => {
    if (user?.isSuperAdmin && !activeOrgId && superAdminOrgsQuery.data?.length) {
      setActiveOrgId(superAdminOrgsQuery.data[0]!.id);
    }
  }, [user?.isSuperAdmin, activeOrgId, superAdminOrgsQuery.data, setActiveOrgId]);

  const activeOrgDetailQuery = useQuery({
    queryKey: ['organization-detail', activeOrgId],
    queryFn: () => fetchOrganizationDetail(activeOrgId!),
    enabled: Boolean(activeOrgId),
  });

  const activeOrg = activeOrgDetailQuery.data;
  const accentColor = activeOrg?.branding.primaryColor ?? activeMembership?.branding.primaryColor ?? '#1e3a8a';

  const tenantOptions = user?.isSuperAdmin
    ? (superAdminOrgsQuery.data ?? []).map((org) => ({
        id: org.id,
        label: org.shortName ? `${org.shortName} (${org.slug})` : org.name,
      }))
    : (user?.memberships ?? []).map((m) => ({
        id: m.organizationId,
        label: m.organizationShortName
          ? `${m.organizationShortName} (${m.role})`
          : `${m.organizationName} (${m.role})`,
      }));

  const canViewMembers =
    effectiveRole === 'SUPER_ADMIN' ||
    effectiveRole === 'ORG_ADMIN' ||
    effectiveRole === 'VOCALIA';
  const canManageOrg = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ORG_ADMIN';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary text-primary-foreground shadow-xs'
        : 'text-muted-foreground hover:bg-secondary hover:text-foreground',
    );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

      <div className="mx-auto grid min-h-[calc(100vh-6px)] max-w-7xl lg:grid-cols-[260px_1fr]">
        <aside className="flex flex-col justify-between border-r bg-card/70 p-5">
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg font-bold text-white shadow-xs"
                style={{ backgroundColor: accentColor }}
              >
                AC
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">Agora Campus</p>
                <p className="truncate text-xs text-muted-foreground">
                  {activeOrg?.shortName ?? activeOrg?.name ?? 'Multi-Tenant SaaS'}
                </p>
              </div>
            </div>

            {tenantOptions.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Centro de Estudiantes activo
                </label>
                <Select
                  value={activeOrgId ?? ''}
                  onChange={(e) => setActiveOrgId(e.target.value || null)}
                  aria-label="Seleccionar Centro de Estudiantes"
                >
                  {tenantOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <nav className="space-y-1">
              <NavLink to="/app" end className={navLinkClass}>
                <LayoutDashboard className="h-4 w-4" />
                Resumen
              </NavLink>

              {activeOrgId && (
                <NavLink to="/app/elections" className={navLinkClass}>
                  <Vote className="h-4 w-4" />
                  Votaciones
                </NavLink>
              )}

              {activeOrgId && (
                <NavLink to="/app/assemblies" className={navLinkClass}>
                  <QrCode className="h-4 w-4" />
                  Asambleas
                </NavLink>
              )}

              {activeOrgId && (
                <NavLink to="/app/careers" className={navLinkClass}>
                  <GraduationCap className="h-4 w-4" />
                  Carreras
                </NavLink>
              )}

              {activeOrgId && canViewMembers && (
                <NavLink to="/app/members" className={navLinkClass}>
                  <Users className="h-4 w-4" />
                  Miembros y Padrón
                </NavLink>
              )}

              {activeOrgId && canManageOrg && (
                <NavLink to="/app/settings" className={navLinkClass}>
                  <Settings className="h-4 w-4" />
                  Configuración CEE
                </NavLink>
              )}

              {effectiveRole === 'SUPER_ADMIN' && (
                <NavLink to="/app/admin/organizations" className={navLinkClass}>
                  <Building2 className="h-4 w-4" />
                  Organizaciones SaaS
                </NavLink>
              )}
            </nav>
          </div>

          <div className="space-y-3 border-t pt-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium">
                  {user?.firstName} {user?.lastName}
                </p>
                {effectiveRole && (
                  <Badge variant={effectiveRole === 'SUPER_ADMIN' ? 'default' : 'secondary'}>
                    {effectiveRole === 'SUPER_ADMIN' && <Shield className="mr-1 h-3 w-3" />}
                    {effectiveRole}
                  </Badge>
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </div>

            <Button variant="outline" size="sm" className="w-full" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </Button>
          </div>
        </aside>

        <main className="p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
