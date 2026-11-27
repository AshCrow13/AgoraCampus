import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { OrgRole } from '@agora/shared';

import type { AuthenticatedRequest, AuthenticatedUser, TenantContext } from './types';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';
export const SUPER_ADMIN_ONLY_KEY = 'superAdminOnly';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const Roles = (...roles: OrgRole[]) => SetMetadata(ROLES_KEY, roles);

export const SuperAdminOnly = () => SetMetadata(SUPER_ADMIN_ONLY_KEY, true);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.user;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContext | undefined => {
    const request = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    return request.tenant;
  },
);
