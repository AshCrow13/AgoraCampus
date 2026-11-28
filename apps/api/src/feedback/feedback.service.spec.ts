import { Test } from '@nestjs/testing';
import type { Membership } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { FeedbackService } from './feedback.service';

describe('FeedbackService', () => {
  let service: FeedbackService;
  let prismaMock: {
    feedbackSubmission: {
      create: jest.Mock;
      findFirst: jest.Mock;
    };
  };
  let auditMock: { record: jest.Mock };

  const membership = {
    id: 'mem-student',
    organizationId: 'org-1',
    isActive: true,
  } as unknown as Membership;

  beforeEach(async () => {
    prismaMock = {
      feedbackSubmission: {
        create: jest.fn(),
        findFirst: jest.fn(),
      },
    };
    auditMock = { record: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        FeedbackService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();

    service = moduleRef.get(FeedbackService);
  });

  it('persists submittedByMembershipId as null and skips audit user logging when anonymous', async () => {
    prismaMock.feedbackSubmission.create.mockResolvedValue({
      id: 'fb-1',
      organizationId: 'org-1',
      category: 'SUGERENCIA',
      subject: 'Horarios',
      message: 'Extender horario de sala de estudio.',
      isAnonymous: true,
      trackingCode: 'FB-ABCD-1234',
      status: 'OPEN',
      adminResponse: null,
      respondedAt: null,
      createdAt: new Date('2026-11-28T00:00:00.000Z'),
      submittedByMembership: null,
    });

    const item = await service.submit('org-1', membership, {
      category: 'SUGERENCIA',
      subject: 'Horarios',
      message: 'Extender horario de sala de estudio.',
      isAnonymous: true,
    });

    expect(prismaMock.feedbackSubmission.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isAnonymous: true,
          submittedByMembershipId: null,
        }),
      }),
    );
    expect(item.author).toBeNull();
    expect(auditMock.record).not.toHaveBeenCalled();
  });

  it('tracks feedback status by tracking code without leaking author', async () => {
    prismaMock.feedbackSubmission.findFirst.mockResolvedValue({
      trackingCode: 'FB-ABCD-1234',
      category: 'BIENESTAR',
      subject: 'Casino',
      status: 'IN_REVIEW',
      adminResponse: 'En revisión',
      respondedAt: new Date('2026-11-28T00:05:00.000Z'),
      createdAt: new Date('2026-11-28T00:00:00.000Z'),
    });

    const tracked = await service.trackByCode('org-1', 'fb-abcd-1234');

    expect(tracked.found).toBe(true);
    expect(tracked.trackingCode).toBe('FB-ABCD-1234');
    expect(tracked.status).toBe('IN_REVIEW');
  });
});
