import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';
import type { AuthenticatedRequest } from './types';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Authentication required');
    }

    const rawParamId = request.params?.organizationId;
    const rawHeaderId = request.headers['x-organization-id'];
    const organizationId =
      typeof rawParamId === 'string' && rawParamId.trim().length > 0
        ? rawParamId.trim()
        : typeof rawHeaderId === 'string' && rawHeaderId.trim().length > 0
          ? rawHeaderId.trim()
          : '';

    if (!organizationId) {
      throw new BadRequestException('organizationId is required');
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
    });

    if (!organization || (!organization.isActive && !user.isSuperAdmin)) {
      throw new NotFoundException('Organización no encontrada');
    }

    if (user.isSuperAdmin) {
      request.tenant = {
        organizationId: organization.id,
        organization,
        membership: null,
        effectiveRole: 'SUPER_ADMIN',
      };
      return true;
    }

    const membership = await this.prisma.membership.findUnique({
      where: {
        organizationId_userId: {
          organizationId: organization.id,
          userId: user.id,
        },
      },
    });

    if (!membership || !membership.isActive) {
      throw new ForbiddenException('No tienes acceso a esta organización');
    }

    request.tenant = {
      organizationId: organization.id,
      organization,
      membership,
      effectiveRole: membership.role,
    };
    return true;
  }
}
