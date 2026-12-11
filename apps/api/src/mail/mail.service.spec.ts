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
    mailBroadcast: {
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      findUnique: jest.Mock;
    };
  };
  let queueMock: { add: jest.Mock };
  let auditMock: { record: jest.Mock };
  let sendMailMock: jest.Mock;
  let configValues: Partial<Record<keyof EnvConfig, unknown>>;

  beforeEach(async () => {
    prismaMock = {
      membership: { count: jest.fn(), findMany: jest.fn() },
      mailBroadcast: {
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        findUnique: jest.fn(),
      },
    };
    queueMock = { add: jest.fn() };
    auditMock = { record: jest.fn() };
    sendMailMock = jest.fn().mockResolvedValue({ messageId: 'msg-1' });
    (nodemailer.createTransport as jest.Mock).mockReturnValue({
      sendMail: sendMailMock,
      close: jest.fn(),
    });
    configValues = {
      SMTP_HOST: 'localhost',
      SMTP_PORT: 1025,
      SMTP_SECURE: false,
      SMTP_FROM: 'Agora <no-reply@agora.local>',
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        MailService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
        { provide: getQueueToken(MAIL_QUEUE), useValue: queueMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: keyof EnvConfig) => configValues[key]),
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
    prismaMock.mailBroadcast.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mailBroadcast.findUnique.mockResolvedValue({
      id: 'mb-1',
      organizationId: 'org-1',
      subject: 'Asamblea',
      bodyText: 'Contenido del correo.',
      targetRole: null,
      organization: { name: 'CEE Informática', shortName: 'CEE Inf' },
    });
    prismaMock.membership.findMany.mockResolvedValue([
      { id: 'mem-1', user: { email: 'a@uach.cl', firstName: 'A', lastName: 'B' } },
      { id: 'mem-2', user: { email: 'c@uach.cl', firstName: 'C', lastName: 'D' } },
    ]);

    await service.processBroadcast('mb-1');

    expect(sendMailMock).toHaveBeenCalledTimes(2);
    expect(prismaMock.mailBroadcast.update).toHaveBeenLastCalledWith({
      where: { id: 'mb-1' },
      data: expect.objectContaining({
        status: 'COMPLETED',
        totalRecipients: 2,
        sentCount: 2,
        failedCount: 0,
      }),
    });
  });

  it('skips sending when broadcast was already claimed (updateMany count = 0)', async () => {
    prismaMock.mailBroadcast.updateMany.mockResolvedValue({ count: 0 });

    await service.processBroadcast('mb-1');

    expect(prismaMock.mailBroadcast.findUnique).not.toHaveBeenCalled();
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('passes SMTP_SECURE and auth credentials to nodemailer when configured', async () => {
    configValues = {
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: 465,
      SMTP_SECURE: true,
      SMTP_USER: 'apikey',
      SMTP_PASS: 'super-secret',
      SMTP_FROM: 'Agora <no-reply@agora.local>',
    };
    prismaMock.mailBroadcast.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mailBroadcast.findUnique.mockResolvedValue({
      id: 'mb-2',
      organizationId: 'org-1',
      subject: 'Aviso',
      bodyText: 'Mensaje',
      targetRole: null,
      organization: { name: 'CEE', shortName: 'CEE' },
    });
    prismaMock.membership.findMany.mockResolvedValue([]);

    await service.processBroadcast('mb-2');

    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 465,
      secure: true,
      auth: {
        user: 'apikey',
        pass: 'super-secret',
      },
    });
  });

  it('reverts status to QUEUED and rethrows on unexpected error when not final attempt', async () => {
    prismaMock.mailBroadcast.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mailBroadcast.findUnique.mockResolvedValue({
      id: 'mb-err',
      organizationId: 'org-1',
      subject: 'Aviso',
      bodyText: 'Mensaje',
      targetRole: null,
      organization: { name: 'CEE', shortName: 'CEE' },
    });
    prismaMock.membership.findMany.mockRejectedValue(new Error('DB connection lost'));

    await expect(service.processBroadcast('mb-err', { isFinalAttempt: false })).rejects.toThrow(
      'DB connection lost',
    );

    expect(prismaMock.mailBroadcast.update).toHaveBeenLastCalledWith({
      where: { id: 'mb-err' },
      data: { status: 'QUEUED' },
    });
  });

  it('reverts to QUEUED and throws for retry when all emails fail on non-final attempt, and marks FAILED on final attempt', async () => {
    prismaMock.mailBroadcast.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.mailBroadcast.findUnique.mockResolvedValue({
      id: 'mb-fail',
      organizationId: 'org-1',
      subject: 'Aviso',
      bodyText: 'Mensaje',
      targetRole: null,
      organization: { name: 'CEE', shortName: 'CEE' },
    });
    prismaMock.membership.findMany.mockResolvedValue([
      { id: 'mem-1', user: { email: 'a@uach.cl', firstName: 'A', lastName: 'B' } },
    ]);
    sendMailMock.mockRejectedValue(new Error('SMTP down'));

    await expect(service.processBroadcast('mb-fail', { isFinalAttempt: false })).rejects.toThrow(
      /retrying/,
    );
    expect(prismaMock.mailBroadcast.update).toHaveBeenLastCalledWith({
      where: { id: 'mb-fail' },
      data: {
        status: 'QUEUED',
        totalRecipients: 1,
        sentCount: 0,
        failedCount: 1,
      },
    });

    await service.processBroadcast('mb-fail', { isFinalAttempt: true });
    expect(prismaMock.mailBroadcast.update).toHaveBeenLastCalledWith({
      where: { id: 'mb-fail' },
      data: expect.objectContaining({
        status: 'FAILED',
        totalRecipients: 1,
        sentCount: 0,
        failedCount: 1,
      }),
    });
  });
});
