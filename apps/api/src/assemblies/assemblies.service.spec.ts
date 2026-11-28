import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Membership } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { AssembliesGateway } from './assemblies.gateway';
import { AssembliesService } from './assemblies.service';
import { AssembliesQrService } from './assemblies-qr.service';

describe('AssembliesService', () => {
  let service: AssembliesService;
  let qrService: AssembliesQrService;
  let prismaMock: {
    assembly: { findFirst: jest.Mock };
    assemblyAttendance: { findUnique: jest.Mock; create: jest.Mock };
  };
  let gatewayMock: {
    buildQuorumSnapshot: jest.Mock;
    emitQuorumUpdate: jest.Mock;
  };
  let auditMock: { record: jest.Mock };

  const user: AuthenticatedUser = {
    id: 'user-1',
    email: 'estudiante@alumnos.uach.cl',
    firstName: 'Diego',
    lastName: 'Muñoz',
    isSuperAdmin: false,
  };

  const membership = {
    id: 'mem-1',
    organizationId: 'org-1',
    userId: 'user-1',
    role: 'STUDENT',
    isActive: true,
  } as unknown as Membership;

  beforeEach(async () => {
    prismaMock = {
      assembly: { findFirst: jest.fn() },
      assemblyAttendance: { findUnique: jest.fn(), create: jest.fn() },
    };

    gatewayMock = {
      buildQuorumSnapshot: jest.fn(),
      emitQuorumUpdate: jest.fn(),
    };
    auditMock = { record: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AssembliesService,
        AssembliesQrService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: AssembliesGateway, useValue: gatewayMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();

    service = moduleRef.get(AssembliesService);
    qrService = moduleRef.get(AssembliesQrService);
  });

  it('registers attendance with valid HMAC token and broadcasts quorum update', async () => {
    const qrSecret = 'secret-hex-value-for-testing-123456';
    prismaMock.assembly.findFirst.mockResolvedValue({
      id: 'asm-1',
      organizationId: 'org-1',
      status: 'OPEN',
      quorumPercentage: 30,
      qrRotationSeconds: 30,
      qrSecret,
    });
    prismaMock.assemblyAttendance.findUnique.mockResolvedValue(null);
    prismaMock.assemblyAttendance.create.mockResolvedValue({
      id: 'att-1',
      checkedInAt: new Date('2026-11-27T23:55:00.000Z'),
      membership: { career: { code: 'ICI' } },
    });
    const quorumSnapshot = {
      assemblyId: 'asm-1',
      organizationId: 'org-1',
      status: 'OPEN',
      attendeesCount: 1,
      eligibleVoters: 3,
      quorumRequiredCount: 1,
      quorumPercentage: 30,
      attendancePercentage: 33.33,
      quorumReached: true,
      latestCheckIn: {
        fullName: 'Diego Muñoz',
        careerCode: 'ICI',
        checkedInAt: '2026-11-27T23:55:00.000Z',
      },
    };
    gatewayMock.buildQuorumSnapshot.mockResolvedValue(quorumSnapshot);

    const issued = qrService.issueToken({
      organizationId: 'org-1',
      assemblyId: 'asm-1',
      qrSecret,
      rotationSeconds: 30,
    });

    const response = await service.checkIn('org-1', 'asm-1', user, membership, {
      token: issued.token,
    });

    expect(response.quorum.quorumReached).toBe(true);
    expect(gatewayMock.emitQuorumUpdate).toHaveBeenCalledWith('org-1', 'asm-1', quorumSnapshot);
  });

  it('rejects duplicate check-in in the same assembly', async () => {
    const qrSecret = 'secret-hex-value-for-testing-123456';
    prismaMock.assembly.findFirst.mockResolvedValue({
      id: 'asm-1',
      organizationId: 'org-1',
      status: 'OPEN',
      quorumPercentage: 30,
      qrRotationSeconds: 30,
      qrSecret,
    });
    prismaMock.assemblyAttendance.findUnique.mockResolvedValue({ id: 'att-existing' });

    const issued = qrService.issueToken({
      organizationId: 'org-1',
      assemblyId: 'asm-1',
      qrSecret,
      rotationSeconds: 30,
    });

    await expect(
      service.checkIn('org-1', 'asm-1', user, membership, { token: issued.token }),
    ).rejects.toThrow(ConflictException);
    expect(gatewayMock.emitQuorumUpdate).not.toHaveBeenCalled();
  });

  it('rejects check-in when assembly is closed', async () => {
    prismaMock.assembly.findFirst.mockResolvedValue({
      id: 'asm-1',
      organizationId: 'org-1',
      status: 'CLOSED',
      quorumPercentage: 30,
      qrRotationSeconds: 30,
      qrSecret: 'abc',
    });

    await expect(
      service.checkIn('org-1', 'asm-1', user, membership, { token: 'v1.asm-1.1.sig' }),
    ).rejects.toThrow(BadRequestException);
  });
});
