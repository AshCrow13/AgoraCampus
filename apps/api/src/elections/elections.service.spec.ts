import { getQueueToken } from '@nestjs/bullmq';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Membership } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { ElectionMinutesService } from './election-minutes.service';
import { CLOSE_ELECTION_JOB, ELECTIONS_QUEUE } from './elections.constants';
import { ElectionsService } from './elections.service';

describe('ElectionsService', () => {
  let service: ElectionsService;
  let prismaMock: {
    election: { findFirst: jest.Mock; update: jest.Mock; updateMany: jest.Mock };
    electionOption: { findFirst: jest.Mock };
    votingReceipt: {
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      count: jest.Mock;
    };
    ballot: { create: jest.Mock; groupBy: jest.Mock };
    membership: { count: jest.Mock };
    $transaction: jest.Mock;
  };
  let storageMock: {
    uploadBuffer: jest.Mock;
    getPresignedDownloadUrl: jest.Mock;
    getObjectBuffer: jest.Mock;
  };
  let minutesMock: { generateMinutesPdf: jest.Mock };
  let auditMock: { record: jest.Mock };
  let queueMock: { add: jest.Mock; getJob: jest.Mock };

  const activeMembership = {
    id: 'mem-1',
    organizationId: 'org-1',
    userId: 'user-1',
    role: 'STUDENT',
    isActive: true,
  } as unknown as Membership;

  beforeEach(async () => {
    prismaMock = {
      election: { findFirst: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
      electionOption: { findFirst: jest.fn() },
      votingReceipt: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        count: jest.fn(),
      },
      ballot: { create: jest.fn(), groupBy: jest.fn() },
      membership: { count: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    };

    storageMock = {
      uploadBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
      getObjectBuffer: jest.fn(),
    };

    minutesMock = {
      generateMinutesPdf: jest.fn(),
    };

    auditMock = {
      record: jest.fn(),
    };

    queueMock = {
      add: jest.fn(),
      getJob: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ElectionsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: StorageService, useValue: storageMock },
        { provide: ElectionMinutesService, useValue: minutesMock },
        { provide: AuditService, useValue: auditMock },
        { provide: getQueueToken(ELECTIONS_QUEUE), useValue: queueMock },
      ],
    }).compile();

    service = moduleRef.get(ElectionsService);
  });

  it('casts secret ballot atomically without identity fields on Ballot', async () => {
    const now = Date.now();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      status: 'OPEN',
      startsAt: new Date(now - 10_000),
      endsAt: new Date(now + 60_000),
    });
    prismaMock.electionOption.findFirst.mockResolvedValue({
      id: 'opt-1',
      electionId: 'el-1',
      organizationId: 'org-1',
    });
    prismaMock.votingReceipt.findUnique.mockResolvedValue(null);
    prismaMock.votingReceipt.create.mockResolvedValue({
      receiptCode: 'AG-ABCD-1234-EF56',
      castAt: new Date('2026-11-27T23:45:00.000Z'),
    });
    prismaMock.ballot.create.mockResolvedValue({ id: 'bal-1' });

    const receipt = await service.castVote('org-1', 'el-1', activeMembership, {
      optionId: 'opt-1',
    });

    expect(receipt.electionId).toBe('el-1');
    expect(receipt.receiptCode).toMatch(/^AG-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
    expect(prismaMock.ballot.create).toHaveBeenCalledWith({
      data: {
        organizationId: 'org-1',
        electionId: 'el-1',
        optionId: 'opt-1',
      },
    });
  });

  it('rejects duplicate voting in the same election', async () => {
    const now = Date.now();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      status: 'OPEN',
      startsAt: new Date(now - 10_000),
      endsAt: new Date(now + 60_000),
    });
    prismaMock.electionOption.findFirst.mockResolvedValue({
      id: 'opt-1',
      electionId: 'el-1',
      organizationId: 'org-1',
    });
    prismaMock.votingReceipt.findUnique.mockResolvedValue({ id: 'rec-existing' });

    await expect(
      service.castVote('org-1', 'el-1', activeMembership, { optionId: 'opt-1' }),
    ).rejects.toThrow(ConflictException);
    expect(prismaMock.ballot.create).not.toHaveBeenCalled();
  });

  it('rejects voting when election is closed or option belongs elsewhere', async () => {
    const now = Date.now();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      status: 'CLOSED',
      startsAt: new Date(now - 20_000),
      endsAt: new Date(now - 10_000),
    });

    await expect(
      service.castVote('org-1', 'el-1', activeMembership, { optionId: 'opt-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('schedules a BullMQ delayed close job when opening an election', async () => {
    const futureEnd = new Date(Date.now() + 60_000);
    prismaMock.election.findFirst
      .mockResolvedValueOnce({
        id: 'el-1',
        organizationId: 'org-1',
        status: 'DRAFT',
        startsAt: new Date(),
        endsAt: futureEnd,
      })
      .mockResolvedValueOnce({
        id: 'el-1',
        organizationId: 'org-1',
        title: 'Consulta',
        description: null,
        status: 'OPEN',
        startsAt: new Date(),
        endsAt: futureEnd,
        closedAt: null,
        minutesObjectKey: null,
        minutesGeneratedAt: null,
        tallySha256: null,
        options: [],
        _count: { receipts: 0 },
      });
    queueMock.add.mockResolvedValue({ id: 'close-election-el-1' });
    prismaMock.election.update.mockResolvedValue({ id: 'el-1', status: 'OPEN' });

    await service.openElection(
      'org-1',
      'el-1',
      { id: 'u1', email: 'a@u.cl', firstName: 'A', lastName: 'B', isSuperAdmin: false },
      activeMembership,
    );

    expect(queueMock.add).toHaveBeenCalledWith(
      CLOSE_ELECTION_JOB,
      { organizationId: 'org-1', electionId: 'el-1' },
      expect.objectContaining({
        jobId: 'close-election-el-1',
        delay: expect.any(Number),
      }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        actorUserId: 'u1',
        action: 'ELECTION_OPENED',
        entityType: 'Election',
        entityId: 'el-1',
      }),
    );
  });

  it('closes election, uploads PDF minutes to S3/MinIO, and stores SHA-256', async () => {
    const now = new Date();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      title: 'Elección CEE',
      description: 'Desc',
      status: 'OPEN',
      startsAt: new Date(now.getTime() - 10_000),
      endsAt: now,
      closeJobId: 'close-election-el-1',
      organization: { name: 'CEE Informática', slug: 'cee-inf-uach' },
      options: [
        { id: 'opt-1', label: 'Lista A' },
        { id: 'opt-2', label: 'Lista B' },
      ],
    });
    prismaMock.ballot.groupBy.mockResolvedValue([{ optionId: 'opt-1', _count: { _all: 2 } }]);
    prismaMock.votingReceipt.count.mockResolvedValue(2);
    prismaMock.membership.count.mockResolvedValue(4);
    minutesMock.generateMinutesPdf.mockResolvedValue({
      buffer: Buffer.from('%PDF-1.4 mock'),
      sha256: 'abc123sha256',
    });
    storageMock.uploadBuffer.mockResolvedValue({
      key: 'orgs/org-1/elections/el-1/acta.pdf',
      sha256: 'abc123sha256',
    });

    prismaMock.election.updateMany.mockResolvedValue({ count: 1 });
    await service.closeElection('org-1', 'el-1', 'AUTO_JOB');

    expect(storageMock.uploadBuffer).toHaveBeenCalledWith(
      'orgs/org-1/elections/el-1/acta.pdf',
      expect.any(Buffer),
      'application/pdf',
      expect.objectContaining({ tallysha256: 'abc123sha256' }),
    );
    expect(prismaMock.election.update).toHaveBeenCalledWith({
      where: { id: 'el-1' },
      data: expect.objectContaining({
        tallySha256: 'abc123sha256',
        minutesObjectKey: 'orgs/org-1/elections/el-1/acta.pdf',
      }),
    });
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-1',
        action: 'ELECTION_CLOSED',
        entityType: 'Election',
        entityId: 'el-1',
      }),
    );
  });

  it('skips PDF generation when concurrent closeElection already transitioned status', async () => {
    const now = new Date();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      title: 'Elección CEE',
      description: 'Desc',
      status: 'OPEN',
      startsAt: new Date(now.getTime() - 10_000),
      endsAt: now,
      closeJobId: null,
      organization: { name: 'CEE Informática', slug: 'cee-inf-uach' },
      options: [],
    });
    prismaMock.election.updateMany.mockResolvedValue({ count: 0 });

    await service.closeElection('org-1', 'el-1', 'AUTO_JOB');

    expect(minutesMock.generateMinutesPdf).not.toHaveBeenCalled();
    expect(storageMock.uploadBuffer).not.toHaveBeenCalled();
  });

  it('retries PDF generation and S3 upload when CLOSED election has missing minutes metadata', async () => {
    const now = new Date();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      title: 'Elección CEE',
      description: 'Desc',
      status: 'CLOSED',
      startsAt: new Date(now.getTime() - 10_000),
      endsAt: now,
      closedAt: now,
      minutesObjectKey: null,
      tallySha256: null,
      closeJobId: 'close-election-el-1',
      organization: { name: 'CEE Informática', slug: 'cee-inf-uach' },
      options: [{ id: 'opt-1', label: 'Lista A' }],
    });
    prismaMock.ballot.groupBy.mockResolvedValue([{ optionId: 'opt-1', _count: { _all: 1 } }]);
    prismaMock.votingReceipt.count.mockResolvedValue(1);
    prismaMock.membership.count.mockResolvedValue(2);
    minutesMock.generateMinutesPdf.mockResolvedValue({
      buffer: Buffer.from('%PDF-1.4 mock'),
      sha256: 'retry-sha256',
    });
    storageMock.uploadBuffer.mockResolvedValue({
      key: 'orgs/org-1/elections/el-1/acta.pdf',
      sha256: 'retry-sha256',
    });

    await service.closeElection('org-1', 'el-1', 'AUTO_JOB');

    expect(prismaMock.election.updateMany).not.toHaveBeenCalled();
    expect(minutesMock.generateMinutesPdf).toHaveBeenCalledTimes(1);
    expect(storageMock.uploadBuffer).toHaveBeenCalledTimes(1);
    expect(prismaMock.election.update).toHaveBeenCalledWith({
      where: { id: 'el-1' },
      data: expect.objectContaining({
        tallySha256: 'retry-sha256',
        minutesObjectKey: 'orgs/org-1/elections/el-1/acta.pdf',
      }),
    });
  });

  it('skips PDF generation when CLOSED election already has minutesObjectKey and tallySha256', async () => {
    const now = new Date();
    prismaMock.election.findFirst.mockResolvedValue({
      id: 'el-1',
      organizationId: 'org-1',
      title: 'Elección CEE',
      description: 'Desc',
      status: 'CLOSED',
      startsAt: new Date(now.getTime() - 10_000),
      endsAt: now,
      closedAt: now,
      minutesObjectKey: 'orgs/org-1/elections/el-1/acta.pdf',
      tallySha256: 'existing-sha256',
      closeJobId: null,
      organization: { name: 'CEE Informática', slug: 'cee-inf-uach' },
      options: [],
    });

    await service.closeElection('org-1', 'el-1', 'AUTO_JOB');

    expect(prismaMock.election.updateMany).not.toHaveBeenCalled();
    expect(minutesMock.generateMinutesPdf).not.toHaveBeenCalled();
    expect(storageMock.uploadBuffer).not.toHaveBeenCalled();
  });

  it('verifies receipt codes accurately', async () => {
    prismaMock.election.findFirst.mockResolvedValue({ id: 'el-1' });
    prismaMock.votingReceipt.findFirst.mockResolvedValueOnce({
      receiptCode: 'AG-1111-2222-3333',
      castAt: new Date('2026-11-27T23:50:00.000Z'),
    });

    const found = await service.verifyReceipt('org-1', 'el-1', 'ag-1111-2222-3333');
    expect(found).toEqual({
      verified: true,
      electionId: 'el-1',
      receiptCode: 'AG-1111-2222-3333',
      castAt: '2026-11-27T23:50:00.000Z',
    });

    prismaMock.votingReceipt.findFirst.mockResolvedValueOnce(null);
    const missing = await service.verifyReceipt('org-1', 'el-1', 'AG-0000-0000-0000');
    expect(missing.verified).toBe(false);
    expect(missing.castAt).toBeNull();
  });
});
