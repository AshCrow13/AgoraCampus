import { randomBytes } from 'node:crypto';

import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  ElectionDetail,
  ElectionMinutesResponse,
  ElectionSummary,
  ElectionTally,
  VerifyReceiptResponse,
  VoteReceiptResponse,
} from '@agora/shared';
import { type Election, type ElectionOption, type Membership, Prisma } from '@prisma/client';
import type { Queue } from 'bullmq';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { CastVoteDto, CreateElectionDto } from './dto/election.dto';
import { ElectionMinutesService } from './election-minutes.service';
import {
  CLOSE_ELECTION_JOB,
  type CloseElectionJobData,
  ELECTIONS_QUEUE,
} from './elections.constants';

@Injectable()
export class ElectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly minutesService: ElectionMinutesService,
    private readonly auditService: AuditService,
    @InjectQueue(ELECTIONS_QUEUE)
    private readonly electionsQueue: Queue<CloseElectionJobData>,
  ) {}

  async listElections(
    organizationId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<ElectionSummary[]> {
    const canViewDrafts =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';

    const elections = await this.prisma.election.findMany({
      where: {
        organizationId,
        ...(canViewDrafts ? {} : { status: { in: ['SCHEDULED', 'OPEN', 'CLOSED'] } }),
      },
      include: {
        _count: {
          select: {
            options: true,
            receipts: true,
          },
        },
        ...(membership
          ? {
              receipts: {
                where: { membershipId: membership.id },
                select: { receiptCode: true },
                take: 1,
              },
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return elections.map((election) => {
      const myReceipt =
        'receipts' in election && Array.isArray(election.receipts)
          ? election.receipts[0]
          : undefined;
      return this.mapElectionSummary(
        election,
        election._count.options,
        election._count.receipts,
        myReceipt?.receiptCode ?? null,
      );
    });
  }

  async getElectionDetail(
    organizationId: string,
    electionId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<ElectionDetail> {
    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
      include: {
        options: {
          orderBy: { displayOrder: 'asc' },
        },
        _count: {
          select: {
            receipts: true,
          },
        },
      },
    });

    if (!election) {
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    const canViewDrafts =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';
    if (!canViewDrafts && (election.status === 'DRAFT' || election.status === 'CANCELLED')) {
      throw new NotFoundException('Elección no disponible');
    }

    const myReceiptRecord = membership
      ? await this.prisma.votingReceipt.findUnique({
          where: {
            electionId_membershipId: {
              electionId: election.id,
              membershipId: membership.id,
            },
          },
          select: {
            receiptCode: true,
            castAt: true,
          },
        })
      : null;

    const results =
      election.status === 'CLOSED'
        ? await this.computeTally(organizationId, election.id, election.options)
        : null;

    return {
      ...this.mapElectionSummary(
        election,
        election.options.length,
        election._count.receipts,
        myReceiptRecord?.receiptCode ?? null,
      ),
      options: election.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        description: opt.description,
        displayOrder: opt.displayOrder,
      })),
      myReceipt: myReceiptRecord
        ? {
            receiptCode: myReceiptRecord.receiptCode,
            castAt: myReceiptRecord.castAt.toISOString(),
          }
        : null,
      results,
      minutesGeneratedAt: election.minutesGeneratedAt?.toISOString() ?? null,
    };
  }

  async createElection(
    organizationId: string,
    userId: string,
    dto: CreateElectionDto,
  ): Promise<ElectionDetail> {
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date();
    const endsAt = new Date(dto.endsAt);

    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
      throw new BadRequestException('Fechas de inicio o cierre inválidas');
    }

    if (endsAt <= startsAt) {
      throw new BadRequestException('La fecha de cierre debe ser posterior a la fecha de inicio');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      return tx.election.create({
        data: {
          organizationId,
          createdByUserId: userId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          status: 'DRAFT',
          startsAt,
          endsAt,
          options: {
            create: dto.options.map((opt, idx) => ({
              organizationId,
              label: opt.label.trim(),
              description: opt.description?.trim() || null,
              displayOrder: idx,
            })),
          },
        },
        include: {
          options: { orderBy: { displayOrder: 'asc' } },
        },
      });
    });

    return {
      ...this.mapElectionSummary(created, created.options.length, 0, null),
      options: created.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        description: opt.description,
        displayOrder: opt.displayOrder,
      })),
      myReceipt: null,
      results: null,
      minutesGeneratedAt: null,
    };
  }

  async openElection(
    organizationId: string,
    electionId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
    ipAddress?: string,
  ): Promise<ElectionDetail> {
    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
    });

    if (!election) {
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    if (election.status !== 'DRAFT' && election.status !== 'SCHEDULED') {
      throw new BadRequestException('Solo se pueden abrir elecciones en estado DRAFT o SCHEDULED');
    }

    const now = Date.now();
    if (election.endsAt.getTime() <= now) {
      throw new BadRequestException(
        'La fecha de cierre debe estar en el futuro para abrir la elección',
      );
    }

    const delayMs = Math.max(0, election.endsAt.getTime() - now);
    const jobId = `close-election-${election.id}`;

    const job = await this.electionsQueue.add(
      CLOSE_ELECTION_JOB,
      { organizationId, electionId: election.id },
      {
        jobId,
        delay: delayMs,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    );

    await this.prisma.election.update({
      where: { id: election.id },
      data: {
        status: 'OPEN',
        closeJobId: job.id ?? jobId,
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: user.id,
      action: 'ELECTION_OPENED',
      entityType: 'Election',
      entityId: election.id,
      metadata: {
        title: election.title,
        endsAt: election.endsAt.toISOString(),
      },
      ipAddress: ipAddress ?? null,
    });

    return this.getElectionDetail(organizationId, election.id, user, membership);
  }

  async castVote(
    organizationId: string,
    electionId: string,
    membership: Membership | null,
    dto: CastVoteDto,
  ): Promise<VoteReceiptResponse> {
    if (!membership || !membership.isActive) {
      throw new ForbiddenException(
        'Solo los miembros activos de esta organización pueden emitir un voto',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const election = await tx.election.findFirst({
          where: { id: electionId, organizationId },
        });

        if (!election) {
          throw new NotFoundException('Elección no encontrada en esta organización');
        }

        const now = new Date();
        if (election.status !== 'OPEN' || now < election.startsAt || now >= election.endsAt) {
          throw new BadRequestException(
            'La elección no está abierta para votación en este momento',
          );
        }

        const option = await tx.electionOption.findFirst({
          where: {
            id: dto.optionId,
            electionId: election.id,
            organizationId,
          },
        });

        if (!option) {
          throw new BadRequestException('La opción seleccionada no pertenece a esta elección');
        }

        const existingReceipt = await tx.votingReceipt.findUnique({
          where: {
            electionId_membershipId: {
              electionId: election.id,
              membershipId: membership.id,
            },
          },
        });

        if (existingReceipt) {
          throw new ConflictException('Ya emitiste tu voto en esta elección');
        }

        const receiptCode = this.generateReceiptCode();

        const receipt = await tx.votingReceipt.create({
          data: {
            organizationId,
            electionId: election.id,
            membershipId: membership.id,
            receiptCode,
          },
        });

        // Secret ballot: stored without userId, membershipId, receiptId, or cast timestamp.
        await tx.ballot.create({
          data: {
            organizationId,
            electionId: election.id,
            optionId: option.id,
          },
        });

        return {
          electionId: election.id,
          receiptCode: receipt.receiptCode,
          castAt: receipt.castAt.toISOString(),
        };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya emitiste tu voto en esta elección');
      }
      throw error;
    }
  }

  async closeElection(
    organizationId: string,
    electionId: string,
    trigger: 'MANUAL' | 'AUTO_JOB',
    user?: AuthenticatedUser,
    membership: Membership | null = null,
    ipAddress?: string,
  ): Promise<ElectionDetail | null> {
    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
      include: {
        organization: true,
        options: {
          orderBy: { displayOrder: 'asc' },
        },
      },
    });

    if (!election) {
      if (trigger === 'AUTO_JOB') {
        return null;
      }
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    if (election.status === 'CANCELLED') {
      if (user) {
        return this.getElectionDetail(organizationId, election.id, user, membership);
      }
      return null;
    }

    const isPendingMinutesRetry =
      election.status === 'CLOSED' && (!election.minutesObjectKey || !election.tallySha256);

    if (election.status === 'CLOSED' && !isPendingMinutesRetry) {
      if (user) {
        return this.getElectionDetail(organizationId, election.id, user, membership);
      }
      return null;
    }

    const closedAt = election.closedAt ?? new Date();
    if (!isPendingMinutesRetry) {
      const transition = await this.prisma.election.updateMany({
        where: {
          id: election.id,
          organizationId,
          status: { in: ['DRAFT', 'SCHEDULED', 'OPEN'] },
        },
        data: {
          status: 'CLOSED',
          closedAt,
        },
      });

      if (transition.count === 0) {
        if (user) {
          return this.getElectionDetail(organizationId, election.id, user, membership);
        }
        return null;
      }

      if (trigger === 'MANUAL' && election.closeJobId) {
        try {
          const scheduledJob = await this.electionsQueue.getJob(election.closeJobId);
          if (scheduledJob) {
            await scheduledJob.remove();
          }
        } catch {
          // Ignore if job is already running or completed.
        }
      }
    }

    const tally = await this.computeTally(organizationId, election.id, election.options);
    const pdf = await this.minutesService.generateMinutesPdf({
      organizationName: election.organization.name,
      organizationSlug: election.organization.slug,
      electionId: election.id,
      title: election.title,
      description: election.description,
      startsAt: election.startsAt,
      endsAt: election.endsAt,
      closedAt,
      trigger,
      tally,
    });

    const objectKey = `orgs/${organizationId}/elections/${election.id}/acta.pdf`;
    const uploaded = await this.storageService.uploadBuffer(
      objectKey,
      pdf.buffer,
      'application/pdf',
      {
        organizationid: organizationId,
        electionid: election.id,
        tallysha256: pdf.sha256,
      },
    );

    await this.prisma.election.update({
      where: { id: election.id },
      data: {
        tallySha256: uploaded.sha256,
        minutesObjectKey: uploaded.key,
        minutesGeneratedAt: new Date(),
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: user?.id ?? null,
      action: 'ELECTION_CLOSED',
      entityType: 'Election',
      entityId: election.id,
      metadata: {
        title: election.title,
        trigger,
        tallySha256: uploaded.sha256,
        totalReceipts: tally.totalReceipts,
      },
      ipAddress: ipAddress ?? null,
    });

    if (user) {
      return this.getElectionDetail(organizationId, election.id, user, membership);
    }
    return null;
  }

  async verifyReceipt(
    organizationId: string,
    electionId: string,
    rawCode: string,
  ): Promise<VerifyReceiptResponse> {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      throw new BadRequestException('Ingresa un código de comprobante');
    }

    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
      select: { id: true },
    });
    if (!election) {
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    const receipt = await this.prisma.votingReceipt.findFirst({
      where: {
        organizationId,
        electionId,
        receiptCode: code,
      },
      select: {
        receiptCode: true,
        castAt: true,
      },
    });

    return {
      verified: Boolean(receipt),
      electionId,
      receiptCode: code,
      castAt: receipt ? receipt.castAt.toISOString() : null,
    };
  }

  async getMinutesMetadata(
    organizationId: string,
    electionId: string,
  ): Promise<ElectionMinutesResponse> {
    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
      select: {
        id: true,
        status: true,
        tallySha256: true,
        minutesObjectKey: true,
        minutesGeneratedAt: true,
      },
    });

    if (!election) {
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    if (
      election.status !== 'CLOSED' ||
      !election.minutesObjectKey ||
      !election.tallySha256 ||
      !election.minutesGeneratedAt
    ) {
      throw new BadRequestException('El acta oficial aún no está disponible para esta elección');
    }

    const downloadUrl = await this.storageService.getPresignedDownloadUrl(
      election.minutesObjectKey,
      300,
    );

    return {
      electionId: election.id,
      tallySha256: election.tallySha256,
      objectKey: election.minutesObjectKey,
      generatedAt: election.minutesGeneratedAt.toISOString(),
      downloadUrl,
    };
  }

  async downloadMinutesPdf(
    organizationId: string,
    electionId: string,
  ): Promise<{ buffer: Buffer; filename: string; sha256: string }> {
    const election = await this.prisma.election.findFirst({
      where: { id: electionId, organizationId },
      select: {
        id: true,
        status: true,
        tallySha256: true,
        minutesObjectKey: true,
      },
    });

    if (!election) {
      throw new NotFoundException('Elección no encontrada en esta organización');
    }

    if (election.status !== 'CLOSED' || !election.minutesObjectKey || !election.tallySha256) {
      throw new BadRequestException('El acta oficial aún no está disponible para descarga');
    }

    const buffer = await this.storageService.getObjectBuffer(election.minutesObjectKey);

    return {
      buffer,
      filename: `acta-${election.id}.pdf`,
      sha256: election.tallySha256,
    };
  }

  private async computeTally(
    organizationId: string,
    electionId: string,
    options: ElectionOption[],
  ): Promise<ElectionTally> {
    const [groupedBallots, totalReceipts, eligibleVoters] = await Promise.all([
      this.prisma.ballot.groupBy({
        by: ['optionId'],
        where: { organizationId, electionId },
        _count: { _all: true },
      }),
      this.prisma.votingReceipt.count({
        where: { organizationId, electionId },
      }),
      this.prisma.membership.count({
        where: { organizationId, isActive: true },
      }),
    ]);

    const votesByOption = new Map<string, number>();
    let totalBallots = 0;

    for (const row of groupedBallots) {
      const count = row._count._all;
      votesByOption.set(row.optionId, count);
      totalBallots += count;
    }

    const optionResults = options.map((opt) => {
      const votes = votesByOption.get(opt.id) ?? 0;
      const percentage = totalBallots > 0 ? Number(((votes / totalBallots) * 100).toFixed(2)) : 0;
      return {
        optionId: opt.id,
        label: opt.label,
        votes,
        percentage,
      };
    });

    const turnoutPercentage =
      eligibleVoters > 0 ? Number(((totalReceipts / eligibleVoters) * 100).toFixed(2)) : 0;

    return {
      totalReceipts,
      totalBallots,
      integrityVerified: totalReceipts === totalBallots,
      eligibleVoters,
      turnoutPercentage,
      options: optionResults,
    };
  }

  private mapElectionSummary(
    election: Election,
    optionsCount: number,
    totalReceipts: number,
    myReceiptCode: string | null,
  ): ElectionSummary {
    return {
      id: election.id,
      organizationId: election.organizationId,
      title: election.title,
      description: election.description,
      status: election.status,
      startsAt: election.startsAt.toISOString(),
      endsAt: election.endsAt.toISOString(),
      closedAt: election.closedAt?.toISOString() ?? null,
      optionsCount,
      totalReceipts,
      hasVoted: myReceiptCode !== null,
      myReceiptCode,
      hasMinutes: Boolean(election.minutesObjectKey),
      tallySha256: election.tallySha256,
    };
  }

  private generateReceiptCode(): string {
    const hex = randomBytes(6).toString('hex').toUpperCase();
    return `AG-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
  }
}
