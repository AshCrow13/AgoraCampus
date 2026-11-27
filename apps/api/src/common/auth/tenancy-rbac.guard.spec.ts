import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import type { PrismaService } from '../../prisma/prisma.service';
import { ROLES_KEY, SUPER_ADMIN_ONLY_KEY } from './decorators';
import { RolesGuard } from './roles.guard';
import { TenantGuard } from './tenant.guard';
import type { AuthenticatedRequest } from './types';

function createHttpContext(request: Partial<AuthenticatedRequest>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => (() => undefined) as unknown as () => void,
    getClass: () => class DummyController {},
  } as unknown as ExecutionContext;
}

describe('TenantGuard & RolesGuard', () => {
  it('blocks cross-tenant access when user has no membership in requested organization', async () => {
    const prismaMock = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org-med', isActive: true }),
      },
      membership: {
        findUnique: jest.fn().mockResolvedValue(null),
      },
    } as unknown as PrismaService;

    const guard = new TenantGuard(prismaMock);
    const ctx = createHttpContext({
      user: {
        id: 'user-inf',
        email: 'presidencia@alumnos.uach.cl',
        firstName: 'Matías',
        lastName: 'Rojas',
        isSuperAdmin: false,
      },
      params: { organizationId: 'org-med' },
      headers: {},
    });

    await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);
  });

  it('allows SUPER_ADMIN to access any active organization via TenantGuard', async () => {
    const prismaMock = {
      organization: {
        findUnique: jest.fn().mockResolvedValue({ id: 'org-med', isActive: true }),
      },
      membership: {
        findUnique: jest.fn(),
      },
    } as unknown as PrismaService;

    const guard = new TenantGuard(prismaMock);
    const request: Partial<AuthenticatedRequest> = {
      user: {
        id: 'super-1',
        email: 'superadmin@agoracampus.dev',
        firstName: 'Camila',
        lastName: 'Paredes',
        isSuperAdmin: true,
      },
      params: { organizationId: 'org-med' },
      headers: {},
    };

    const allowed = await guard.canActivate(createHttpContext(request));

    expect(allowed).toBe(true);
    expect(request.tenant?.effectiveRole).toBe('SUPER_ADMIN');
    expect(prismaMock.membership.findUnique).not.toHaveBeenCalled();
  });

  it('enforces @Roles and @SuperAdminOnly in RolesGuard', () => {
    const reflectorMock = {
      getAllAndOverride: jest.fn((key: string) => {
        if (key === SUPER_ADMIN_ONLY_KEY) return false;
        if (key === ROLES_KEY) return ['ORG_ADMIN'];
        return undefined;
      }),
    } as unknown as Reflector;

    const guard = new RolesGuard(reflectorMock);

    const studentCtx = createHttpContext({
      user: {
        id: 'user-1',
        email: 'estudiante@alumnos.uach.cl',
        firstName: 'Diego',
        lastName: 'Muñoz',
        isSuperAdmin: false,
      },
      tenant: {
        organizationId: 'org-1',
        organization: {} as never,
        membership: { role: 'STUDENT' } as never,
        effectiveRole: 'STUDENT',
      },
    });

    expect(() => guard.canActivate(studentCtx)).toThrow(ForbiddenException);

    const adminCtx = createHttpContext({
      user: {
        id: 'user-2',
        email: 'presidencia@alumnos.uach.cl',
        firstName: 'Matías',
        lastName: 'Rojas',
        isSuperAdmin: false,
      },
      tenant: {
        organizationId: 'org-1',
        organization: {} as never,
        membership: { role: 'ORG_ADMIN' } as never,
        effectiveRole: 'ORG_ADMIN',
      },
    });

    expect(guard.canActivate(adminCtx)).toBe(true);
  });
});
