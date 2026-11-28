import { Injectable, Logger } from '@nestjs/common';
import type { AuditLogItem } from '@agora/shared';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';

export interface RecordAuditParams {
  organizationId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          organizationId: params.organizationId ?? null,
          actorUserId: params.actorUserId ?? null,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId ?? null,
          metadata: params.metadata ? (params.metadata as Prisma.InputJsonValue) : undefined,
          ipAddress: params.ipAddress ?? null,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to persist audit log (${params.action}): ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  async listByOrganization(organizationId: string, limit = 50): Promise<AuditLogItem[]> {
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const logs = await this.prisma.auditLog.findMany({
      where: { organizationId },
      include: {
        actor: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return logs.map((log) => ({
      id: log.id,
      organizationId: log.organizationId,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      metadata:
        log.metadata && typeof log.metadata === 'object' && !Array.isArray(log.metadata)
          ? (log.metadata as Record<string, unknown>)
          : null,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt.toISOString(),
      actor: log.actor
        ? {
            id: log.actor.id,
            fullName: `${log.actor.firstName} ${log.actor.lastName}`,
            email: log.actor.email,
          }
        : null,
    }));
  }
}
