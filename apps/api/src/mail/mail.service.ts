import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MailBroadcastItem } from '@agora/shared';
import type { Queue } from 'bullmq';
import nodemailer from 'nodemailer';

import { AuditService } from '../audit/audit.service';
import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateMailBroadcastDto } from './dto/mail.dto';
import { MAIL_QUEUE, SEND_BROADCAST_JOB, type SendBroadcastJobData } from './mail.constants';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
    @InjectQueue(MAIL_QUEUE)
    private readonly mailQueue: Queue<SendBroadcastJobData>,
  ) {}

  async listBroadcasts(organizationId: string): Promise<MailBroadcastItem[]> {
    const broadcasts = await this.prisma.mailBroadcast.findMany({
      where: { organizationId },
      include: {
        createdBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
      take: 30,
    });

    return broadcasts.map((item) => ({
      id: item.id,
      organizationId: item.organizationId,
      subject: item.subject,
      bodyText: item.bodyText,
      targetRole: item.targetRole,
      status: item.status,
      totalRecipients: item.totalRecipients,
      sentCount: item.sentCount,
      failedCount: item.failedCount,
      completedAt: item.completedAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
      createdByName: `${item.createdBy.firstName} ${item.createdBy.lastName}`,
    }));
  }

  async createBroadcast(
    organizationId: string,
    userId: string,
    dto: CreateMailBroadcastDto,
    ipAddress?: string,
  ): Promise<MailBroadcastItem> {
    const totalRecipients = await this.prisma.membership.count({
      where: {
        organizationId,
        isActive: true,
        user: { isActive: true },
        ...(dto.targetRole ? { role: dto.targetRole } : {}),
      },
    });

    if (totalRecipients === 0) {
      throw new BadRequestException('No hay destinatarios activos para el filtro seleccionado');
    }

    const created = await this.prisma.mailBroadcast.create({
      data: {
        organizationId,
        createdByUserId: userId,
        subject: dto.subject.trim(),
        bodyText: dto.bodyText.trim(),
        targetRole: dto.targetRole ?? null,
        status: 'QUEUED',
        totalRecipients,
      },
      include: {
        createdBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    const job = await this.mailQueue.add(
      SEND_BROADCAST_JOB,
      { organizationId, broadcastId: created.id },
      {
        jobId: `mail-broadcast-${created.id}`,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );

    await this.prisma.mailBroadcast.update({
      where: { id: created.id },
      data: { jobId: job.id ?? `mail-broadcast-${created.id}` },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: userId,
      action: 'MAIL_BATCH_QUEUED',
      entityType: 'MailBroadcast',
      entityId: created.id,
      metadata: {
        subject: created.subject,
        targetRole: created.targetRole,
        totalRecipients,
      },
      ipAddress,
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      subject: created.subject,
      bodyText: created.bodyText,
      targetRole: created.targetRole,
      status: created.status,
      totalRecipients: created.totalRecipients,
      sentCount: created.sentCount,
      failedCount: created.failedCount,
      completedAt: created.completedAt?.toISOString() ?? null,
      createdAt: created.createdAt.toISOString(),
      createdByName: `${created.createdBy.firstName} ${created.createdBy.lastName}`,
    };
  }

  async processBroadcast(
    broadcastId: string,
    options: { isFinalAttempt?: boolean } = {},
  ): Promise<void> {
    const isFinalAttempt = options.isFinalAttempt ?? true;

    const claimed = await this.prisma.mailBroadcast.updateMany({
      where: { id: broadcastId, status: 'QUEUED' },
      data: { status: 'PROCESSING' },
    });

    if (claimed.count === 0) {
      return;
    }

    const broadcast = await this.prisma.mailBroadcast.findUnique({
      where: { id: broadcastId },
      include: {
        organization: {
          select: { name: true, shortName: true },
        },
      },
    });

    if (!broadcast) {
      return;
    }

    const smtpUser = this.configService.get('SMTP_USER', { infer: true });
    const smtpPass = this.configService.get('SMTP_PASS', { infer: true });

    const transporter = nodemailer.createTransport({
      host: this.configService.get('SMTP_HOST', { infer: true }),
      port: this.configService.get('SMTP_PORT', { infer: true }),
      secure: this.configService.get('SMTP_SECURE', { infer: true }),
      ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
    });

    const smtpFrom = this.configService.get('SMTP_FROM', { infer: true });
    const orgLabel = broadcast.organization.shortName ?? broadcast.organization.name;

    let totalRecipients = 0;
    let sentCount = 0;
    let failedCount = 0;

    try {
      const pageSize = 50;
      const chunkSize = 10;
      let cursorId: string | undefined;

      while (true) {
        const page = await this.prisma.membership.findMany({
          where: {
            organizationId: broadcast.organizationId,
            isActive: true,
            user: { isActive: true },
            ...(broadcast.targetRole ? { role: broadcast.targetRole } : {}),
          },
          select: {
            id: true,
            user: {
              select: {
                email: true,
                firstName: true,
                lastName: true,
              },
            },
          },
          orderBy: { id: 'asc' },
          take: pageSize,
          ...(cursorId ? { cursor: { id: cursorId }, skip: 1 } : {}),
        });

        if (page.length === 0) {
          break;
        }

        totalRecipients += page.length;

        for (let i = 0; i < page.length; i += chunkSize) {
          const batch = page.slice(i, i + chunkSize);
          const results = await Promise.allSettled(
            batch.map((m) =>
              transporter.sendMail({
                from: smtpFrom,
                to: m.user.email,
                subject: `[${orgLabel}] ${broadcast.subject}`,
                text: `Hola ${m.user.firstName},\n\n${broadcast.bodyText}\n\n— ${broadcast.organization.name}`,
              }),
            ),
          );

          for (const res of results) {
            if (res.status === 'fulfilled') {
              sentCount += 1;
            } else {
              failedCount += 1;
              this.logger.warn(`Mail delivery failed in broadcast ${broadcast.id}: ${res.reason}`);
            }
          }
        }

        if (page.length < pageSize) {
          break;
        }
        cursorId = page[page.length - 1]?.id;
      }
    } catch (error) {
      if (sentCount === 0 && !isFinalAttempt) {
        await this.prisma.mailBroadcast.update({
          where: { id: broadcast.id },
          data: { status: 'QUEUED' },
        });
      } else {
        await this.prisma.mailBroadcast.update({
          where: { id: broadcast.id },
          data: {
            status: 'FAILED',
            totalRecipients,
            sentCount,
            failedCount,
            completedAt: new Date(),
          },
        });
      }
      throw error;
    } finally {
      transporter.close?.();
    }

    if (sentCount === 0 && failedCount > 0 && !isFinalAttempt) {
      await this.prisma.mailBroadcast.update({
        where: { id: broadcast.id },
        data: {
          status: 'QUEUED',
          totalRecipients,
          sentCount: 0,
          failedCount,
        },
      });
      throw new Error(`All ${failedCount} emails failed in broadcast ${broadcast.id}; retrying`);
    }

    await this.prisma.mailBroadcast.update({
      where: { id: broadcast.id },
      data: {
        status: sentCount === 0 && failedCount > 0 ? 'FAILED' : 'COMPLETED',
        totalRecipients,
        sentCount,
        failedCount,
        completedAt: new Date(),
      },
    });
  }
}
