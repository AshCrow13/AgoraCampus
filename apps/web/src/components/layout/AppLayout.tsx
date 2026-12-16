import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  CalendarDays,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquareLock,
  QrCode,
  ScrollText,
  Settings,
  Shield,
  Users,
  Vote,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { fetchAllOrganizations, fetchOrganizationDetail } from '@/lib/api';
import { cn } from '@/lib/utils';

export function AppLayout() {
  const { user, activeOrgId, setActiveOrgId, activeMembership, effectiveRole, logout } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
  const accentColor =
    activeOrg?.branding.primaryColor ?? activeMembership?.branding.primaryColor ?? '#1e3a8a';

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
    effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ORG_ADMIN' || effectiveRole === 'VOCALIA';
  const canManageOrg = effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'ORG_ADMIN';

  const handleTenantChange = (nextOrgId: string | null) => {
    setActiveOrgId(nextOrgId);
    void queryClient.invalidateQueries();
    if (location.pathname.startsWith('/app/elections/')) {
      navigate('/app/elections');
    } else if (location.pathname.startsWith('/app/assemblies/')) {
      navigate('/app/assemblies');
    }
  };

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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-md"
      >
        Saltar al contenido principal
      </a>
      <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

      <div className="flex items-center justify-between border-b bg-card px-4 py-3 lg:hidden">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-md text-xs font-bold text-white"
            style={{ backgroundColor: accentColor }}
          >
            AC
          </div>
          <span className="text-sm font-semibold">
            {activeOrg?.shortName ?? activeOrg?.name ?? 'Agora Campus'}
          </span>
        </div>
        <Button
          variant="outline"
          size="icon"
          onClick={() => setMobileNavOpen((open) => !open)}
          aria-label={mobileNavOpen ? 'Cerrar menú' : 'Abrir menú'}
        >
          {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </Button>
      </div>

      <div className="mx-auto grid min-h-[calc(100vh-6px)] max-w-7xl lg:grid-cols-[260px_1fr]">
        <aside
          className={cn(
            'flex-col justify-between border-r bg-card/70 p-5 lg:flex',
            mobileNavOpen ? 'flex border-b lg:border-b-0' : 'hidden',
          )}
        >
          <div className="space-y-6">
            <div className="hidden items-center gap-3 lg:flex">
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
                <label
                  htmlFor="tenant-selector"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Centro de Estudiantes activo
                </label>
                <Select
                  id="tenant-selector"
                  value={activeOrgId ?? ''}
                  onChange={(e) => handleTenantChange(e.target.value || null)}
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

            <nav className="space-y-1" onClick={() => setMobileNavOpen(false)}>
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
                <NavLink to="/app/activities" className={navLinkClass}>
                  <CalendarDays className="h-4 w-4" />
                  Actividades
                </NavLink>
              )}

              {activeOrgId && (
                <NavLink to="/app/documents" className={navLinkClass}>
                  <FolderOpen className="h-4 w-4" />
                  Documentos
                </NavLink>
              )}

              {activeOrgId && (
                <NavLink to="/app/feedback" className={navLinkClass}>
                  <MessageSquareLock className="h-4 w-4" />
                  Feedback
                </NavLink>
              )}

              {activeOrgId && canViewMembers && (
                <NavLink to="/app/mail" className={navLinkClass}>
                  <Mail className="h-4 w-4" />
                  Correos en Lote
                </NavLink>
              )}

              {activeOrgId && canViewMembers && (
                <NavLink to="/app/audit" className={navLinkClass}>
                  <ScrollText className="h-4 w-4" />
                  Auditoría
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

          <div className="mt-6 space-y-3 border-t pt-4">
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

            <Button
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </Button>
          </div>
        </aside>

        <main id="main-content" className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
