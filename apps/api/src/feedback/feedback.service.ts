import { randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { FeedbackItem, FeedbackTrackResponse } from '@agora/shared';
import { type Membership, Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateFeedbackDto, RespondFeedbackDto } from './dto/feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async submit(
    organizationId: string,
    membership: Membership | null,
    dto: CreateFeedbackDto,
  ): Promise<FeedbackItem> {
    if (!membership || !membership.isActive) {
      throw new ForbiddenException('Solo los miembros activos del CEE pueden enviar feedback');
    }

    const isAnonymous = dto.isAnonymous !== false;

    const maxAttempts = 3;
    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const trackingCode = this.generateTrackingCode();
      try {
        const created = await this.prisma.feedbackSubmission.create({
          data: {
            organizationId,
            category: dto.category,
            subject: dto.subject.trim(),
            message: dto.message.trim(),
            isAnonymous,
            // Real anonymity: never store membershipId or log actorUserId when anonymous.
            submittedByMembershipId: isAnonymous ? null : membership.id,
            trackingCode,
            status: 'OPEN',
          },
          include: {
            submittedByMembership: {
              include: {
                user: {
                  select: {
                    firstName: true,
                    lastName: true,
                    email: true,
                  },
                },
              },
            },
          },
        });

        return this.mapFeedbackItem(created);
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002' &&
          attempt < maxAttempts
        ) {
          continue;
        }
        throw error;
      }
    }

    throw new Error('No se pudo generar un código de seguimiento único');
  }

  async trackByCode(organizationId: string, rawCode: string): Promise<FeedbackTrackResponse> {
    const trackingCode = rawCode.trim().toUpperCase();
    if (!trackingCode) {
      throw new BadRequestException('Ingresa un código de seguimiento');
    }

    const found = await this.prisma.feedbackSubmission.findFirst({
      where: {
        organizationId,
        trackingCode,
      },
      select: {
        trackingCode: true,
        category: true,
        subject: true,
        status: true,
        adminResponse: true,
        respondedAt: true,
        createdAt: true,
      },
    });

    if (!found) {
      return {
        found: false,
        trackingCode,
        category: null,
        subject: null,
        status: null,
        adminResponse: null,
        respondedAt: null,
        createdAt: null,
      };
    }

    return {
      found: true,
      trackingCode: found.trackingCode,
      category: found.category,
      subject: found.subject,
      status: found.status,
      adminResponse: found.adminResponse,
      respondedAt: found.respondedAt?.toISOString() ?? null,
      createdAt: found.createdAt.toISOString(),
    };
  }

  async listInbox(organizationId: string): Promise<FeedbackItem[]> {
    const items = await this.prisma.feedbackSubmission.findMany({
      where: { organizationId },
      include: {
        submittedByMembership: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return items.map((item) => this.mapFeedbackItem(item));
  }

  async respond(
    organizationId: string,
    feedbackId: string,
    actorUserId: string,
    dto: RespondFeedbackDto,
    ipAddress?: string,
  ): Promise<FeedbackItem> {
    const existing = await this.prisma.feedbackSubmission.findFirst({
      where: { id: feedbackId, organizationId },
    });

    if (!existing) {
      throw new NotFoundException('Registro de feedback no encontrado en esta organización');
    }

    const updated = await this.prisma.feedbackSubmission.update({
      where: { id: existing.id },
      data: {
        status: dto.status,
        adminResponse: dto.adminResponse.trim(),
        respondedAt: new Date(),
      },
      include: {
        submittedByMembership: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
          },
        },
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId,
      action: 'FEEDBACK_RESPONDED',
      entityType: 'FeedbackSubmission',
      entityId: updated.id,
      metadata: { status: updated.status, trackingCode: updated.trackingCode },
      ipAddress,
    });

    return this.mapFeedbackItem(updated);
  }

  private mapFeedbackItem(item: {
    id: string;
    organizationId: string;
    category: FeedbackItem['category'];
    subject: string;
    message: string;
    isAnonymous: boolean;
    trackingCode: string;
    status: FeedbackItem['status'];
    adminResponse: string | null;
    respondedAt: Date | null;
    createdAt: Date;
    submittedByMembership: {
      user: { firstName: string; lastName: string; email: string };
    } | null;
  }): FeedbackItem {
    return {
      id: item.id,
      organizationId: item.organizationId,
      category: item.category,
      subject: item.subject,
      message: item.message,
      isAnonymous: item.isAnonymous,
      author:
        item.isAnonymous || !item.submittedByMembership
          ? null
          : {
              fullName: `${item.submittedByMembership.user.firstName} ${item.submittedByMembership.user.lastName}`,
              email: item.submittedByMembership.user.email,
            },
      trackingCode: item.trackingCode,
      status: item.status,
      adminResponse: item.adminResponse,
      respondedAt: item.respondedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    };
  }

  private generateTrackingCode(): string {
    const hex = randomBytes(4).toString('hex').toUpperCase();
    return `FB-${hex.slice(0, 4)}-${hex.slice(4, 8)}`;
  }
}
