import { Injectable } from '@nestjs/common';
import type { OrganizationAnalytics } from '@agora/shared';

import { PrismaService } from '../prisma/prisma.service';

const round2 = (value: number): number => Number(value.toFixed(2));

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getOrganizationAnalytics(organizationId: string): Promise<OrganizationAnalytics> {
    const [activeMembers, careers, membersByCareerRaw, membersByRoleRaw, documentsCount] =
      await Promise.all([
        this.prisma.membership.count({
          where: { organizationId, isActive: true },
        }),
        this.prisma.career.findMany({
          where: { organizationId, isActive: true },
          select: { id: true, code: true, name: true },
          orderBy: { code: 'asc' },
        }),
        this.prisma.membership.groupBy({
          by: ['careerId'],
          where: { organizationId, isActive: true },
          _count: { _all: true },
        }),
        this.prisma.membership.groupBy({
          by: ['role'],
          where: { organizationId, isActive: true },
          _count: { _all: true },
        }),
        this.prisma.document.count({
          where: { organizationId },
        }),
      ]);

    const [elections, electionsCount, totalVotesCast, assemblies, assembliesCount] =
      await Promise.all([
        this.prisma.election.findMany({
          where: { organizationId },
          select: {
            id: true,
            title: true,
            status: true,
            _count: { select: { receipts: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        this.prisma.election.count({
          where: { organizationId },
        }),
        this.prisma.votingReceipt.count({
          where: { organizationId },
        }),
        this.prisma.assembly.findMany({
          where: { organizationId },
          select: {
            id: true,
            title: true,
            status: true,
            quorumPercentage: true,
            _count: { select: { attendances: true } },
          },
          orderBy: { scheduledAt: 'desc' },
          take: 100,
        }),
        this.prisma.assembly.count({
          where: { organizationId },
        }),
      ]);

    const [
      activities,
      activitiesCount,
      totalActivityRegistrations,
      feedbackByCategoryRaw,
      feedbackByStatusRaw,
      mailBroadcastsSent,
    ] = await Promise.all([
      this.prisma.activity.findMany({
        where: { organizationId },
        select: {
          id: true,
          title: true,
          capacity: true,
          _count: { select: { registrations: true } },
        },
        orderBy: { startsAt: 'desc' },
        take: 8,
      }),
      this.prisma.activity.count({
        where: { organizationId },
      }),
      this.prisma.activityRegistration.count({
        where: { organizationId },
      }),
      this.prisma.feedbackSubmission.groupBy({
        by: ['category'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.feedbackSubmission.groupBy({
        by: ['status'],
        where: { organizationId },
        _count: { _all: true },
      }),
      this.prisma.mailBroadcast.count({
        where: { organizationId, status: 'COMPLETED' },
      }),
    ]);

    const careerById = new Map(careers.map((c) => [c.id, c]));

    const membersByCareer = membersByCareerRaw
      .map((group) => {
        const career = group.careerId ? careerById.get(group.careerId) : undefined;
        return {
          careerCode: career?.code ?? 'SIN_CARRERA',
          careerName: career?.name ?? 'Sin carrera asignada',
          count: group._count._all,
        };
      })
      .sort((a, b) => b.count - a.count);

    const membersByRole = membersByRoleRaw.map((group) => ({
      role: group.role,
      count: group._count._all,
    }));

    const allElectionParticipation = elections.map((election) => {
      const receiptsCount = election._count.receipts;
      const participationPct =
        activeMembers > 0 ? round2((receiptsCount / activeMembers) * 100) : 0;
      return {
        electionId: election.id,
        title: election.title,
        status: election.status,
        receiptsCount,
        eligibleMembers: activeMembers,
        participationPct,
      };
    });

    const avgElectionParticipationPct =
      allElectionParticipation.length > 0
        ? round2(
            allElectionParticipation.reduce((acc, item) => acc + item.participationPct, 0) /
              allElectionParticipation.length,
          )
        : 0;

    const allAssemblyQuorum = assemblies.map((assembly) => {
      const attendeesCount = assembly._count.attendances;
      const quorumRequiredCount =
        activeMembers > 0
          ? Math.max(1, Math.ceil((activeMembers * assembly.quorumPercentage) / 100))
          : 0;
      const attendancePct = activeMembers > 0 ? round2((attendeesCount / activeMembers) * 100) : 0;
      const quorumReached = activeMembers > 0 && attendeesCount >= quorumRequiredCount;

      return {
        assemblyId: assembly.id,
        title: assembly.title,
        status: assembly.status,
        attendeesCount,
        quorumRequiredCount,
        attendancePct,
        quorumPercentage: assembly.quorumPercentage,
        quorumReached,
      };
    });

    const quorumReachedRatePct =
      allAssemblyQuorum.length > 0
        ? round2(
            (allAssemblyQuorum.filter((item) => item.quorumReached).length /
              allAssemblyQuorum.length) *
              100,
          )
        : 0;

    const electionParticipation = allElectionParticipation.slice(0, 8);
    const assemblyQuorum = allAssemblyQuorum.slice(0, 8);

    const feedbackByCategory = feedbackByCategoryRaw.map((group) => ({
      category: group.category,
      count: group._count._all,
    }));

    const feedbackByStatus = feedbackByStatusRaw.map((group) => ({
      status: group.status,
      count: group._count._all,
    }));

    const openFeedbackCount = feedbackByStatus
      .filter((item) => item.status === 'OPEN' || item.status === 'IN_REVIEW')
      .reduce((acc, item) => acc + item.count, 0);

    const activityOccupancy = activities.map((activity) => {
      const registrationsCount = activity._count.registrations;
      const occupancyPct =
        activity.capacity && activity.capacity > 0
          ? round2((registrationsCount / activity.capacity) * 100)
          : null;
      return {
        activityId: activity.id,
        title: activity.title,
        registrationsCount,
        capacity: activity.capacity,
        occupancyPct,
      };
    });

    return {
      organizationId,
      generatedAt: new Date().toISOString(),
      kpis: {
        activeMembers,
        careersCount: careers.length,
        electionsCount,
        totalVotesCast,
        avgElectionParticipationPct,
        assembliesCount,
        quorumReachedRatePct,
        activitiesCount,
        totalActivityRegistrations,
        documentsCount,
        openFeedbackCount,
        mailBroadcastsSent,
      },
      membersByCareer,
      membersByRole,
      electionParticipation,
      assemblyQuorum,
      feedbackByCategory,
      feedbackByStatus,
      activityOccupancy,
    };
  }
}
