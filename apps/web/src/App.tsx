import type { OrgRole } from '@agora/shared';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AssembliesPage } from '@/pages/AssembliesPage';
import { AssemblyDetailPage } from '@/pages/AssemblyDetailPage';
import { CareersPage } from '@/pages/CareersPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ElectionDetailPage } from '@/pages/ElectionDetailPage';
import { ElectionsPage } from '@/pages/ElectionsPage';
import { LoginPage } from '@/pages/LoginPage';
import { MembersPage } from '@/pages/MembersPage';
import { OrgSettingsPage } from '@/pages/OrgSettingsPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { SuperAdminOrgsPage } from '@/pages/SuperAdminOrgsPage';

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
        Validando sesión...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}

function RequireRole({
  roles,
  children,
}: {
  roles: Array<OrgRole | 'SUPER_ADMIN'>;
  children: ReactNode;
}) {
  const { effectiveRole } = useAuth();

  if (!effectiveRole || !roles.includes(effectiveRole)) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/app"
            element={
              <RequireAuth>
                <AppLayout />
              </RequireAuth>
            }
          >
            <Route index element={<DashboardPage />} />
            <Route path="elections" element={<ElectionsPage />} />
            <Route path="elections/:electionId" element={<ElectionDetailPage />} />
            <Route path="assemblies" element={<AssembliesPage />} />
            <Route path="assemblies/:assemblyId" element={<AssemblyDetailPage />} />
            <Route path="careers" element={<CareersPage />} />
            <Route
              path="members"
              element={
                <RequireRole roles={['ORG_ADMIN', 'VOCALIA', 'SUPER_ADMIN']}>
                  <MembersPage />
                </RequireRole>
              }
            />
            <Route
              path="settings"
              element={
                <RequireRole roles={['ORG_ADMIN', 'SUPER_ADMIN']}>
                  <OrgSettingsPage />
                </RequireRole>
              }
            />
            <Route
              path="admin/organizations"
              element={
                <RequireRole roles={['SUPER_ADMIN']}>
                  <SuperAdminOrgsPage />
                </RequireRole>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
