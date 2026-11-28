import { getQueueToken } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import nodemailer from 'nodemailer';

import { AuditService } from '../audit/audit.service';
import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { MAIL_QUEUE, SEND_BROADCAST_JOB } from './mail.constants';
import { MailService } from './mail.service';

jest.mock('nodemailer', () => ({
  __esModule: true,
  default: {
    createTransport: jest.fn(),
  },
}));

describe('MailService', () => {
  let service: MailService;
  let prismaMock: {
    membership: { count: jest.Mock; findMany: jest.Mock };
    mailBroadcast: { create: jest.Mock; update: jest.Mock; findUnique: jest.Mock };
  };
  let queueMock: { add: jest.Mock };
  let auditMock: { record: jest.Mock };
  let sendMailMock: jest.Mock;

  beforeEach(async () => {
    prismaMock = {
      membership: { count: jest.fn(), findMany: jest.fn() },
      mailBroadcast: { create: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
    };
    queueMock = { add: jest.fn() };
    auditMock = { record: jest.fn() };
    sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: sendMailMock });

    const moduleRef = await Test.createTestingModule({
      providers: [
        MailService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
        { provide: getQueueToken(MAIL_QUEUE), useValue: queueMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: keyof EnvConfig) => {
              if (key === 'SMTP_HOST') return 'localhost';
              if (key === 'SMTP_PORT') return 1025;
              if (key === 'SMTP_FROM') return 'Agora <no-reply@agora.local>';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(MailService);
  });

  it('queues a mail broadcast in BullMQ and records audit log', async () => {
    prismaMock.membership.count.mockResolvedValue(3);
    prismaMock.mailBroadcast.create.mockResolvedValue({
      id: 'mb-1',
      organizationId: 'org-1',
      subject: 'Asamblea',
      bodyText: 'Recordatorio de asamblea general.',
      targetRole: null,
      status: 'QUEUED',
      totalRecipients: 3,
      sentCount: 0,
      failedCount: 0,
      completedAt: null,
      createdAt: new Date('2026-11-28T00:00:00.000Z'),
      createdBy: { firstName: 'Matías', lastName: 'Rojas' },
    });
    queueMock.add.mockResolvedValue({ id: 'mail-broadcast-mb-1' });

    const result = await service.createBroadcast('org-1', 'user-1', {
      subject: 'Asamblea',
      bodyText: 'Recordatorio de asamblea general.',
    });

    expect(result.totalRecipients).toBe(3);
    expect(queueMock.add).toHaveBeenCalledWith(
      SEND_BROADCAST_JOB,
      { organizationId: 'org-1', broadcastId: 'mb-1' },
      expect.objectContaining({ jobId: 'mail-broadcast-mb-1' }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'MAIL_BATCH_QUEUED' }),
    );
  });

  it('processes broadcast recipients and updates sentCount', async () => {
    prismaMock.mailBroadcast.findUnique.mockResolvedValue({
      id: 'mb-1',
      organizationId: 'org-1',
      subject: 'Asamblea',
      bodyText: 'Contenido del correo.',
      targetRole: null,
      organization: { name: 'CEE Informática', shortName: 'CEE Inf' },
    });
    prismaMock.membership.findMany.mockResolvedValue([
      { user: { email: 'a@uach.cl', firstName: 'A', lastName: 'B' } },
      { user: { email: 'c@uach.cl', firstName: 'C', lastName: 'D' } },
    ]);

    await service.processBroadcast('mb-1');

    expect(sendMailMock).toHaveBeenCalledTimes(2);
    expect(prismaMock.mailBroadcast.update).toHaveBeenLastCalledWith({
      where: { id: 'mb-1' },
      data: expect.objectContaining({
        status: 'COMPLETED',
        sentCount: 2,
        failedCount: 0,
      }),
    });
  });
});
