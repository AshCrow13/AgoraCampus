import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Membership } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { ActivitiesService } from './activities.service';

describe('ActivitiesService', () => {
  let service: ActivitiesService;
  let prismaMock: {
    activity: { findFirst: jest.Mock; create: jest.Mock };
    activityRegistration: { findUnique: jest.Mock; count: jest.Mock; create: jest.Mock };
    $queryRaw: jest.Mock;
    $transaction: jest.Mock;
  };
  let auditMock: { record: jest.Mock };

  const membership = {
    id: 'mem-1',
    organizationId: 'org-1',
    isActive: true,
  } as unknown as Membership;

  beforeEach(async () => {
    prismaMock = {
      activity: { findFirst: jest.fn(), create: jest.fn() },
      activityRegistration: {
        findUnique: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
      },
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'act-1' }]),
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    };
    auditMock = { record: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ActivitiesService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();

    service = moduleRef.get(ActivitiesService);
  });

  it('registers member when capacity is available', async () => {
    prismaMock.activity.findFirst.mockResolvedValue({
      id: 'act-1',
      organizationId: 'org-1',
      title: 'Taller',
      description: null,
      location: 'Lab',
      category: 'ACADEMICO',
      status: 'PUBLISHED',
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3600_000),
      capacity: 10,
    });
    prismaMock.activityRegistration.findUnique.mockResolvedValue(null);
    prismaMock.activityRegistration.count.mockResolvedValue(3);
    prismaMock.activityRegistration.create.mockResolvedValue({ id: 'reg-1' });

    const item = await service.registerMember('org-1', 'act-1', membership);

    expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1);
    expect(item.isRegistered).toBe(true);
    expect(item.registrationsCount).toBe(4);
    expect(item.remainingSpots).toBe(6);
  });

  it('rejects registration when activity capacity is full', async () => {
    prismaMock.activity.findFirst.mockResolvedValue({
      id: 'act-1',
      organizationId: 'org-1',
      status: 'PUBLISHED',
      capacity: 2,
    });
    prismaMock.activityRegistration.findUnique.mockResolvedValue(null);
    prismaMock.activityRegistration.count.mockResolvedValue(2);

    await expect(service.registerMember('org-1', 'act-1', membership)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects duplicate registration', async () => {
    prismaMock.activity.findFirst.mockResolvedValue({
      id: 'act-1',
      organizationId: 'org-1',
      status: 'PUBLISHED',
      capacity: 10,
    });
    prismaMock.activityRegistration.findUnique.mockResolvedValue({ id: 'reg-existing' });

    await expect(service.registerMember('org-1', 'act-1', membership)).rejects.toThrow(
      ConflictException,
    );
  });
});
