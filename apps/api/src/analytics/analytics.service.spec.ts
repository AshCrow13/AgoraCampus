import { Test } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service';
import { AnalyticsService } from './analytics.service';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prismaMock: {
    membership: { count: jest.Mock; groupBy: jest.Mock };
    career: { findMany: jest.Mock };
    election: { findMany: jest.Mock; count: jest.Mock };
    votingReceipt: { count: jest.Mock };
    assembly: { findMany: jest.Mock; count: jest.Mock };
    activity: { findMany: jest.Mock; count: jest.Mock };
    activityRegistration: { count: jest.Mock };
    document: { count: jest.Mock };
    feedbackSubmission: { groupBy: jest.Mock };
    mailBroadcast: { count: jest.Mock };
  };

  beforeEach(async () => {
    prismaMock = {
      membership: { count: jest.fn(), groupBy: jest.fn() },
      career: { findMany: jest.fn() },
      election: { findMany: jest.fn(), count: jest.fn() },
      votingReceipt: { count: jest.fn() },
      assembly: { findMany: jest.fn(), count: jest.fn() },
      activity: { findMany: jest.fn(), count: jest.fn() },
      activityRegistration: { count: jest.fn() },
      document: { count: jest.fn() },
      feedbackSubmission: { groupBy: jest.fn() },
      mailBroadcast: { count: jest.fn() },
    };

    const moduleRef = await Test.createTestingModule({
      providers: [AnalyticsService, { provide: PrismaService, useValue: prismaMock }],
    }).compile();

    service = moduleRef.get(AnalyticsService);
  });

  it('aggregates KPIs, career counts, election participation, quorum rate and open feedback', async () => {
    prismaMock.membership.count.mockResolvedValue(10);
    prismaMock.career.findMany.mockResolvedValue([
      { id: 'car-1', code: 'ICI', name: 'Ingeniería Civil en Informática' },
    ]);
    prismaMock.membership.groupBy
      .mockResolvedValueOnce([
        { careerId: 'car-1', _count: { _all: 8 } },
        { careerId: null, _count: { _all: 2 } },
      ])
      .mockResolvedValueOnce([
        { role: 'ORG_ADMIN', _count: { _all: 1 } },
        { role: 'STUDENT', _count: { _all: 9 } },
      ]);
    prismaMock.election.findMany.mockResolvedValue([
      { id: 'el-1', title: 'Consulta Presupuesto', status: 'CLOSED', _count: { receipts: 6 } },
    ]);
    prismaMock.election.count.mockResolvedValue(1);
    prismaMock.votingReceipt.count.mockResolvedValue(6);
    prismaMock.assembly.findMany.mockResolvedValue([
      {
        id: 'asm-1',
        title: 'Asamblea General',
        status: 'OPEN',
        quorumPercentage: 40,
        _count: { attendances: 5 },
      },
      {
        id: 'asm-2',
        title: 'Asamblea Extraordinaria',
        status: 'SCHEDULED',
        quorumPercentage: 50,
        _count: { attendances: 2 },
      },
    ]);
    prismaMock.assembly.count.mockResolvedValue(2);
    prismaMock.activity.findMany.mockResolvedValue([
      { id: 'act-1', title: 'Taller Docker', capacity: 20, _count: { registrations: 10 } },
    ]);
    prismaMock.activity.count.mockResolvedValue(1);
    prismaMock.activityRegistration.count.mockResolvedValue(10);
    prismaMock.document.count.mockResolvedValue(4);
    prismaMock.feedbackSubmission.groupBy
      .mockResolvedValueOnce([
        { category: 'SUGERENCIA', _count: { _all: 3 } },
        { category: 'BIENESTAR', _count: { _all: 1 } },
      ])
      .mockResolvedValueOnce([
        { status: 'OPEN', _count: { _all: 1 } },
        { status: 'IN_REVIEW', _count: { _all: 2 } },
        { status: 'RESOLVED', _count: { _all: 1 } },
      ]);
    prismaMock.mailBroadcast.count.mockResolvedValue(2);

    const analytics = await service.getOrganizationAnalytics('org-1');

    expect(analytics.kpis).toEqual({
      activeMembers: 10,
      careersCount: 1,
      electionsCount: 1,
      totalVotesCast: 6,
      avgElectionParticipationPct: 60,
      assembliesCount: 2,
      quorumReachedRatePct: 50,
      activitiesCount: 1,
      totalActivityRegistrations: 10,
      documentsCount: 4,
      openFeedbackCount: 3,
      mailBroadcastsSent: 2,
    });
    expect(analytics.membersByCareer).toEqual([
      { careerCode: 'ICI', careerName: 'Ingeniería Civil en Informática', count: 8 },
      { careerCode: 'SIN_CARRERA', careerName: 'Sin carrera asignada', count: 2 },
    ]);
    expect(analytics.assemblyQuorum[0]).toMatchObject({
      quorumRequiredCount: 4,
      attendancePct: 50,
      quorumReached: true,
    });
    expect(analytics.activityOccupancy[0]?.occupancyPct).toBe(50);
  });

  it('handles empty organization safely without NaN percentages', async () => {
    prismaMock.membership.count.mockResolvedValue(0);
    prismaMock.career.findMany.mockResolvedValue([]);
    prismaMock.membership.groupBy.mockResolvedValue([]);
    prismaMock.election.findMany.mockResolvedValue([]);
    prismaMock.election.count.mockResolvedValue(0);
    prismaMock.votingReceipt.count.mockResolvedValue(0);
    prismaMock.assembly.findMany.mockResolvedValue([
      {
        id: 'asm-empty',
        title: 'Asamblea vacía',
        status: 'SCHEDULED',
        quorumPercentage: 30,
        _count: { attendances: 0 },
      },
    ]);
    prismaMock.assembly.count.mockResolvedValue(1);
    prismaMock.activity.findMany.mockResolvedValue([
      { id: 'act-open', title: 'Charla abierta', capacity: null, _count: { registrations: 0 } },
    ]);
    prismaMock.activity.count.mockResolvedValue(1);
    prismaMock.activityRegistration.count.mockResolvedValue(0);
    prismaMock.document.count.mockResolvedValue(0);
    prismaMock.feedbackSubmission.groupBy.mockResolvedValue([]);
    prismaMock.mailBroadcast.count.mockResolvedValue(0);

    const analytics = await service.getOrganizationAnalytics('org-empty');

    expect(analytics.kpis.avgElectionParticipationPct).toBe(0);
    expect(analytics.kpis.quorumReachedRatePct).toBe(0);
    expect(analytics.assemblyQuorum[0]).toMatchObject({
      quorumRequiredCount: 0,
      attendancePct: 0,
      quorumReached: false,
    });
    expect(analytics.activityOccupancy[0]?.occupancyPct).toBeNull();
  });
});
