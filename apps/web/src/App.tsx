import type { OrgRole } from '@agora/shared';
import { lazy, type ReactNode, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AppLayout } from '@/components/layout/AppLayout';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';

const LoginPage = lazy(() => import('@/pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import('@/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })),
);
const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const ElectionsPage = lazy(() =>
  import('@/pages/ElectionsPage').then((m) => ({ default: m.ElectionsPage })),
);
const ElectionDetailPage = lazy(() =>
  import('@/pages/ElectionDetailPage').then((m) => ({ default: m.ElectionDetailPage })),
);
const AssembliesPage = lazy(() =>
  import('@/pages/AssembliesPage').then((m) => ({ default: m.AssembliesPage })),
);
const AssemblyDetailPage = lazy(() =>
  import('@/pages/AssemblyDetailPage').then((m) => ({ default: m.AssemblyDetailPage })),
);
const ActivitiesPage = lazy(() =>
  import('@/pages/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage })),
);
const DocumentsPage = lazy(() =>
  import('@/pages/DocumentsPage').then((m) => ({ default: m.DocumentsPage })),
);
const FeedbackPage = lazy(() =>
  import('@/pages/FeedbackPage').then((m) => ({ default: m.FeedbackPage })),
);
const MailBroadcastsPage = lazy(() =>
  import('@/pages/MailBroadcastsPage').then((m) => ({ default: m.MailBroadcastsPage })),
);
const AuditLogsPage = lazy(() =>
  import('@/pages/AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })),
);
const CareersPage = lazy(() =>
  import('@/pages/CareersPage').then((m) => ({ default: m.CareersPage })),
);
const MembersPage = lazy(() =>
  import('@/pages/MembersPage').then((m) => ({ default: m.MembersPage })),
);
const OrgSettingsPage = lazy(() =>
  import('@/pages/OrgSettingsPage').then((m) => ({ default: m.OrgSettingsPage })),
);
const SuperAdminOrgsPage = lazy(() =>
  import('@/pages/SuperAdminOrgsPage').then((m) => ({ default: m.SuperAdminOrgsPage })),
);

function PageLoader() {
  return (
    <div className="flex min-h-[200px] items-center justify-center text-sm text-muted-foreground">
      Cargando vista...
    </div>
  );
}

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
        <Suspense fallback={<PageLoader />}>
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
              <Route path="activities" element={<ActivitiesPage />} />
              <Route path="documents" element={<DocumentsPage />} />
              <Route path="feedback" element={<FeedbackPage />} />
              <Route
                path="mail"
                element={
                  <RequireRole roles={['ORG_ADMIN', 'VOCALIA', 'SUPER_ADMIN']}>
                    <MailBroadcastsPage />
                  </RequireRole>
                }
              />
              <Route
                path="audit"
                element={
                  <RequireRole roles={['ORG_ADMIN', 'VOCALIA', 'SUPER_ADMIN']}>
                    <AuditLogsPage />
                  </RequireRole>
                }
              />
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
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
