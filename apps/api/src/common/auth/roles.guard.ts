import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { OrgRole } from '@agora/shared';

import { ROLES_KEY, SUPER_ADMIN_ONLY_KEY } from './decorators';
import type { AuthenticatedRequest } from './types';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const superAdminOnly = this.reflector.getAllAndOverride<boolean>(SUPER_ADMIN_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const requiredRoles = this.reflector.getAllAndOverride<OrgRole[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Usuario no autenticado');
    }

    if (superAdminOnly) {
      if (!user.isSuperAdmin) {
        throw new ForbiddenException('Requiere rol SUPER_ADMIN');
      }
      return true;
    }

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    if (user.isSuperAdmin) {
      return true;
    }

    const membership = request.tenant?.membership;
    if (!membership || !requiredRoles.includes(membership.role)) {
      throw new ForbiddenException('Permisos insuficientes en esta organización');
    }

    return true;
  }
}
