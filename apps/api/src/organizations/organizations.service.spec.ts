import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../prisma/prisma.service';
import { OrganizationsService } from './organizations.service';

describe('OrganizationsService', () => {
  let service: OrganizationsService;
  let prismaMock: {
    career: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
    };
    membership: {
      findFirst: jest.Mock;
      count: jest.Mock;
      update: jest.Mock;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      career: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
      },
      membership: {
        findFirst: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
      },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [OrganizationsService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();

    service = moduleRef.get(OrganizationsService);
  });

  it('prevents demoting the last active ORG_ADMIN of an organization', async () => {
    prismaMock.membership.findFirst.mockResolvedValue({
      id: 'mem-admin',
      organizationId: 'org-1',
      role: 'ORG_ADMIN',
      isActive: true,
    });
    prismaMock.membership.count.mockResolvedValue(0);

    await expect(
      service.updateMembership('org-1', 'mem-admin', { role: 'STUDENT' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects assigning a careerId from another organization', async () => {
    prismaMock.membership.findFirst.mockResolvedValue({
      id: 'mem-student',
      organizationId: 'org-1',
      role: 'STUDENT',
      isActive: true,
    });
    prismaMock.career.findFirst.mockResolvedValue(null);

    await expect(
      service.updateMembership('org-1', 'mem-student', { careerId: 'career-from-org-2' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects duplicate career code within the same organization', async () => {
    prismaMock.career.findUnique.mockResolvedValue({ id: 'car-1', code: 'ICI' });

    await expect(
      service.createCareer('org-1', { code: 'ici', name: 'Informática' }),
    ).rejects.toThrow(ConflictException);
  });

  it('maps Prisma P2002 to ConflictException on duplicate studentIdentifier', async () => {
    prismaMock.membership.findFirst.mockResolvedValue({
      id: 'mem-student',
      organizationId: 'org-1',
      role: 'STUDENT',
      isActive: true,
    });
    prismaMock.membership.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      service.updateMembership('org-1', 'mem-student', { studentIdentifier: '19.842.115-4' }),
    ).rejects.toThrow(ConflictException);
  });
});
