import type { AuthMembership, AuthUser, LoginInput, OrgRole, RegisterInput } from '@agora/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  fetchMe,
  loginRequest,
  logoutRequest,
  refreshSession,
  registerRequest,
  setAccessToken,
} from '@/lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  isInitializing: boolean;
  activeOrgId: string | null;
  setActiveOrgId: (orgId: string | null) => void;
  activeMembership: AuthMembership | null;
  effectiveRole: OrgRole | 'SUPER_ADMIN' | null;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const ACTIVE_ORG_STORAGE_KEY = 'agora_active_org_id';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [activeOrgId, setActiveOrgIdState] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_ORG_STORAGE_KEY),
  );

  const syncDefaultOrg = useCallback((nextUser: AuthUser | null) => {
    if (!nextUser) {
      setActiveOrgIdState(null);
      localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      return;
    }

    setActiveOrgIdState((current) => {
      if (nextUser.isSuperAdmin) {
        return current ?? nextUser.memberships[0]?.organizationId ?? null;
      }
      const stillValid = current && nextUser.memberships.some((m) => m.organizationId === current);
      const nextId = stillValid ? current : (nextUser.memberships[0]?.organizationId ?? null);
      if (nextId) {
        localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, nextId);
      } else {
        localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      }
      return nextId;
    });
  }, []);

  const setActiveOrgId = useCallback((orgId: string | null) => {
    setActiveOrgIdState(orgId);
    if (orgId) {
      localStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
    } else {
      localStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const refreshed = await refreshSession();
        if (!active) return;
        if (refreshed) {
          setUser(refreshed.user);
          syncDefaultOrg(refreshed.user);
        } else {
          setUser(null);
        }
      } catch {
        if (active) {
          setAccessToken(null);
          setUser(null);
        }
      } finally {
        if (active) {
          setIsInitializing(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [syncDefaultOrg]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUser> => {
      const response = await loginRequest(input);
      queryClient.clear();
      setUser(response.user);
      syncDefaultOrg(response.user);
      return response.user;
    },
    [queryClient, syncDefaultOrg],
  );

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthUser> => {
      const response = await registerRequest(input);
      queryClient.clear();
      setUser(response.user);
      syncDefaultOrg(response.user);
      return response.user;
    },
    [queryClient, syncDefaultOrg],
  );

  const logout = useCallback(async (): Promise<void> => {
    await logoutRequest();
    queryClient.clear();
    setUser(null);
    syncDefaultOrg(null);
  }, [queryClient, syncDefaultOrg]);

  const refreshUser = useCallback(async (): Promise<void> => {
    const nextUser = await fetchMe();
    setUser(nextUser);
    syncDefaultOrg(nextUser);
  }, [syncDefaultOrg]);

  const activeMembership = useMemo(() => {
    if (!user || !activeOrgId) return null;
    return user.memberships.find((m) => m.organizationId === activeOrgId) ?? null;
  }, [user, activeOrgId]);

  const effectiveRole = useMemo<OrgRole | 'SUPER_ADMIN' | null>(() => {
    if (!user) return null;
    if (user.isSuperAdmin) return 'SUPER_ADMIN';
    return activeMembership?.role ?? null;
  }, [user, activeMembership]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isInitializing,
      activeOrgId,
      setActiveOrgId,
      activeMembership,
      effectiveRole,
      login,
      register,
      logout,
      refreshUser,
    }),
    [
      user,
      isInitializing,
      activeOrgId,
      setActiveOrgId,
      activeMembership,
      effectiveRole,
      login,
      register,
      logout,
      refreshUser,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
