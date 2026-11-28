import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ActivityItem } from '@agora/shared';
import { type Activity, type Membership, Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listActivities(
    organizationId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<ActivityItem[]> {
    const canViewAll =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';

    const activities = await this.prisma.activity.findMany({
      where: {
        organizationId,
        ...(canViewAll ? {} : { status: { in: ['PUBLISHED', 'COMPLETED'] } }),
      },
      include: {
        _count: { select: { registrations: true } },
        ...(membership
          ? {
              registrations: {
                where: { membershipId: membership.id },
                select: { id: true },
                take: 1,
              },
            }
          : {}),
      },
      orderBy: [{ startsAt: 'asc' }],
    });

    return activities.map((act) => {
      const registered =
        'registrations' in act && Array.isArray(act.registrations) && act.registrations.length > 0;
      return this.mapActivity(act, act._count.registrations, registered);
    });
  }

  async createActivity(
    organizationId: string,
    userId: string,
    dto: CreateActivityDto,
    ipAddress?: string,
  ): Promise<ActivityItem> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException('La fecha de término debe ser posterior a la fecha de inicio');
    }

    const created = await this.prisma.activity.create({
      data: {
        organizationId,
        createdByUserId: userId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        location: dto.location?.trim() || null,
        category: dto.category.trim().toUpperCase(),
        status: 'PUBLISHED',
        startsAt,
        endsAt,
        capacity: dto.capacity ?? null,
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: userId,
      action: 'ACTIVITY_CREATED',
      entityType: 'Activity',
      entityId: created.id,
      metadata: { title: created.title, category: created.category },
      ipAddress,
    });

    return this.mapActivity(created, 0, false);
  }

  async updateActivity(
    organizationId: string,
    activityId: string,
    userId: string,
    dto: UpdateActivityDto,
    ipAddress?: string,
  ): Promise<ActivityItem> {
    const existing = await this.prisma.activity.findFirst({
      where: { id: activityId, organizationId },
    });

    if (!existing) {
      throw new NotFoundException('Actividad no encontrada en esta organización');
    }

    const nextStartsAt = dto.startsAt ? new Date(dto.startsAt) : existing.startsAt;
    const nextEndsAt = dto.endsAt ? new Date(dto.endsAt) : existing.endsAt;
    if (nextEndsAt <= nextStartsAt) {
      throw new BadRequestException('La fecha de término debe ser posterior a la fecha de inicio');
    }

    const updated = await this.prisma.activity.update({
      where: { id: existing.id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
        ...(dto.location !== undefined ? { location: dto.location.trim() || null } : {}),
        ...(dto.category !== undefined ? { category: dto.category.trim().toUpperCase() } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.startsAt !== undefined ? { startsAt: nextStartsAt } : {}),
        ...(dto.endsAt !== undefined ? { endsAt: nextEndsAt } : {}),
        ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
      },
      include: {
        _count: { select: { registrations: true } },
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: userId,
      action: 'ACTIVITY_UPDATED',
      entityType: 'Activity',
      entityId: updated.id,
      metadata: { status: updated.status },
      ipAddress,
    });

    return this.mapActivity(updated, updated._count.registrations, false);
  }

  async registerMember(
    organizationId: string,
    activityId: string,
    membership: Membership | null,
  ): Promise<ActivityItem> {
    if (!membership || !membership.isActive) {
      throw new ForbiddenException('Solo los miembros activos del CEE pueden inscribirse');
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "activities"
          WHERE "id" = ${activityId} AND "organizationId" = ${organizationId}
          FOR UPDATE
        `;

        const activity = await tx.activity.findFirst({
          where: { id: activityId, organizationId },
        });

        if (!activity) {
          throw new NotFoundException('Actividad no encontrada en esta organización');
        }

        if (activity.status !== 'PUBLISHED') {
          throw new BadRequestException('Esta actividad no admite inscripciones actualmente');
        }

        const existing = await tx.activityRegistration.findUnique({
          where: {
            activityId_membershipId: {
              activityId: activity.id,
              membershipId: membership.id,
            },
          },
        });

        if (existing) {
          throw new ConflictException('Ya estás inscrito en esta actividad');
        }

        const currentCount = await tx.activityRegistration.count({
          where: { organizationId, activityId: activity.id },
        });

        if (activity.capacity !== null && currentCount >= activity.capacity) {
          throw new BadRequestException('No quedan cupos disponibles para esta actividad');
        }

        await tx.activityRegistration.create({
          data: {
            organizationId,
            activityId: activity.id,
            membershipId: membership.id,
          },
        });

        return this.mapActivity(activity, currentCount + 1, true);
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya estás inscrito en esta actividad');
      }
      throw error;
    }
  }

  async unregisterMember(
    organizationId: string,
    activityId: string,
    membership: Membership | null,
  ): Promise<ActivityItem> {
    if (!membership || !membership.isActive) {
      throw new ForbiddenException('Membresía inactiva o inexistente');
    }

    const activity = await this.prisma.activity.findFirst({
      where: { id: activityId, organizationId },
    });

    if (!activity) {
      throw new NotFoundException('Actividad no encontrada en esta organización');
    }

    await this.prisma.activityRegistration.deleteMany({
      where: {
        organizationId,
        activityId: activity.id,
        membershipId: membership.id,
      },
    });

    const count = await this.prisma.activityRegistration.count({
      where: { organizationId, activityId: activity.id },
    });

    return this.mapActivity(activity, count, false);
  }

  private mapActivity(
    activity: Activity,
    registrationsCount: number,
    isRegistered: boolean,
  ): ActivityItem {
    const remainingSpots =
      activity.capacity !== null ? Math.max(0, activity.capacity - registrationsCount) : null;

    return {
      id: activity.id,
      organizationId: activity.organizationId,
      title: activity.title,
      description: activity.description,
      location: activity.location,
      category: activity.category,
      status: activity.status,
      startsAt: activity.startsAt.toISOString(),
      endsAt: activity.endsAt.toISOString(),
      capacity: activity.capacity,
      registrationsCount,
      remainingSpots,
      isRegistered,
    };
  }
}
