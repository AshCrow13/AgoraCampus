import { randomBytes } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AssemblyAttendee,
  AssemblyCheckInResponse,
  AssemblyDetail,
  AssemblyQrToken,
  AssemblySummary,
  QuorumLatestCheckIn,
  QuorumSnapshot,
} from '@agora/shared';
import { type Assembly, type Membership, Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { AssembliesGateway } from './assemblies.gateway';
import { AssembliesQrService } from './assemblies-qr.service';
import type { AssemblyCheckInDto, CreateAssemblyDto } from './dto/assembly.dto';

@Injectable()
export class AssembliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly qrService: AssembliesQrService,
    private readonly gateway: AssembliesGateway,
    private readonly auditService: AuditService,
  ) {}

  async listAssemblies(
    organizationId: string,
    membership: Membership | null,
  ): Promise<AssemblySummary[]> {
    const assemblies = await this.prisma.assembly.findMany({
      where: { organizationId },
      include: {
        _count: { select: { attendances: true } },
        ...(membership
          ? {
              attendances: {
                where: { membershipId: membership.id },
                select: { checkedInAt: true },
                take: 1,
              },
            }
          : {}),
      },
      orderBy: [{ scheduledAt: 'desc' }],
    });

    const eligibleVoters = await this.prisma.membership.count({
      where: { organizationId, isActive: true },
    });

    return assemblies.map((assembly) => {
      const myAttendance =
        'attendances' in assembly && Array.isArray(assembly.attendances)
          ? assembly.attendances[0]
          : undefined;
      const quorum = this.computeQuorumFromCounts(
        assembly,
        assembly._count.attendances,
        eligibleVoters,
        null,
      );
      return this.mapAssemblySummary(assembly, quorum, myAttendance?.checkedInAt ?? null);
    });
  }

  async getAssemblyDetail(
    organizationId: string,
    assemblyId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<AssemblyDetail> {
    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      throw new NotFoundException('Asamblea no encontrada en esta organización');
    }

    const canViewAttendees =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';

    const [quorum, myAttendance, attendees] = await Promise.all([
      this.gateway.buildQuorumSnapshot(
        organizationId,
        assembly.id,
        assembly.status,
        assembly.quorumPercentage,
      ),
      membership
        ? this.prisma.assemblyAttendance.findUnique({
            where: {
              assemblyId_membershipId: {
                assemblyId: assembly.id,
                membershipId: membership.id,
              },
            },
            select: { checkedInAt: true },
          })
        : Promise.resolve(null),
      canViewAttendees ? this.fetchAttendees(organizationId, assembly.id) : Promise.resolve(null),
    ]);

    return {
      ...this.mapAssemblySummary(assembly, quorum, myAttendance?.checkedInAt ?? null),
      attendees,
    };
  }

  async createAssembly(
    organizationId: string,
    userId: string,
    dto: CreateAssemblyDto,
  ): Promise<AssemblyDetail> {
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new BadRequestException('Fecha programada inválida');
    }

    const created = await this.prisma.assembly.create({
      data: {
        organizationId,
        createdByUserId: userId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        location: dto.location?.trim() || null,
        status: 'SCHEDULED',
        scheduledAt,
        quorumPercentage: dto.quorumPercentage,
        qrRotationSeconds: dto.qrRotationSeconds,
        qrSecret: randomBytes(32).toString('hex'),
      },
    });

    const quorum = await this.gateway.buildQuorumSnapshot(
      organizationId,
      created.id,
      created.status,
      created.quorumPercentage,
    );

    return {
      ...this.mapAssemblySummary(created, quorum, null),
      attendees: [],
    };
  }

  async openAssembly(
    organizationId: string,
    assemblyId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
    ipAddress?: string,
  ): Promise<AssemblyDetail> {
    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      throw new NotFoundException('Asamblea no encontrada en esta organización');
    }

    if (assembly.status !== 'SCHEDULED') {
      throw new BadRequestException('Solo se pueden abrir asambleas programadas (SCHEDULED)');
    }

    const updated = await this.prisma.assembly.update({
      where: { id: assembly.id },
      data: {
        status: 'OPEN',
        openedAt: new Date(),
      },
    });

    const quorum = await this.gateway.buildQuorumSnapshot(
      organizationId,
      updated.id,
      updated.status,
      updated.quorumPercentage,
    );
    this.gateway.emitQuorumUpdate(organizationId, updated.id, quorum);

    await this.auditService.record({
      organizationId,
      actorUserId: user.id,
      action: 'ASSEMBLY_OPENED',
      entityType: 'Assembly',
      entityId: updated.id,
      metadata: {
        title: updated.title,
        quorumPercentage: updated.quorumPercentage,
      },
      ipAddress: ipAddress ?? null,
    });

    return this.getAssemblyDetail(organizationId, updated.id, user, membership);
  }

  async closeAssembly(
    organizationId: string,
    assemblyId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
    ipAddress?: string,
  ): Promise<AssemblyDetail> {
    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      throw new NotFoundException('Asamblea no encontrada en esta organización');
    }

    if (assembly.status !== 'OPEN') {
      throw new BadRequestException('Solo se pueden cerrar asambleas abiertas (OPEN)');
    }

    const updated = await this.prisma.assembly.update({
      where: { id: assembly.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
      },
    });

    const quorum = await this.gateway.buildQuorumSnapshot(
      organizationId,
      updated.id,
      updated.status,
      updated.quorumPercentage,
    );
    this.gateway.emitQuorumUpdate(organizationId, updated.id, quorum);

    await this.auditService.record({
      organizationId,
      actorUserId: user.id,
      action: 'ASSEMBLY_CLOSED',
      entityType: 'Assembly',
      entityId: updated.id,
      metadata: {
        title: updated.title,
        attendeesCount: quorum.attendeesCount,
        quorumReached: quorum.quorumReached,
      },
      ipAddress: ipAddress ?? null,
    });

    return this.getAssemblyDetail(organizationId, updated.id, user, membership);
  }

  async getCurrentQrToken(organizationId: string, assemblyId: string): Promise<AssemblyQrToken> {
    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      throw new NotFoundException('Asamblea no encontrada en esta organización');
    }

    if (assembly.status !== 'OPEN') {
      throw new BadRequestException(
        'El QR dinámico solo está activo mientras la asamblea está abierta',
      );
    }

    return this.qrService.issueToken({
      organizationId,
      assemblyId: assembly.id,
      qrSecret: assembly.qrSecret,
      rotationSeconds: assembly.qrRotationSeconds,
    });
  }

  async checkIn(
    organizationId: string,
    assemblyId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
    dto: AssemblyCheckInDto,
  ): Promise<AssemblyCheckInResponse> {
    if (!membership || !membership.isActive) {
      throw new ForbiddenException(
        'Solo los miembros activos de este CEE pueden registrar asistencia',
      );
    }

    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      throw new NotFoundException('Asamblea no encontrada en esta organización');
    }

    if (assembly.status !== 'OPEN') {
      throw new BadRequestException('La asamblea no está abierta para registro de asistencia');
    }

    const verification = this.qrService.verifyToken({
      rawInput: dto.token,
      organizationId,
      assemblyId: assembly.id,
      qrSecret: assembly.qrSecret,
      rotationSeconds: assembly.qrRotationSeconds,
    });

    if (!verification.valid) {
      if (verification.reason === 'EXPIRED') {
        throw new BadRequestException(
          'El código QR ha expirado; escanea el código vigente en pantalla',
        );
      }
      throw new BadRequestException('Código QR inválido para esta asamblea');
    }

    const existing = await this.prisma.assemblyAttendance.findUnique({
      where: {
        assemblyId_membershipId: {
          assemblyId: assembly.id,
          membershipId: membership.id,
        },
      },
    });

    if (existing) {
      throw new ConflictException('Ya registraste tu asistencia en esta asamblea');
    }

    let attendance;
    try {
      attendance = await this.prisma.assemblyAttendance.create({
        data: {
          organizationId,
          assemblyId: assembly.id,
          membershipId: membership.id,
          method: 'QR_HMAC',
          qrSlot: verification.slot,
        },
        include: {
          membership: {
            include: {
              career: { select: { code: true } },
            },
          },
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Ya registraste tu asistencia en esta asamblea');
      }
      throw error;
    }

    const latestCheckIn: QuorumLatestCheckIn = {
      fullName: `${user.firstName} ${user.lastName}`,
      careerCode: attendance.membership.career?.code ?? null,
      checkedInAt: attendance.checkedInAt.toISOString(),
    };

    const quorum = await this.gateway.buildQuorumSnapshot(
      organizationId,
      assembly.id,
      assembly.status,
      assembly.quorumPercentage,
      latestCheckIn,
    );

    this.gateway.emitQuorumUpdate(organizationId, assembly.id, quorum);

    return {
      assemblyId: assembly.id,
      checkedInAt: attendance.checkedInAt.toISOString(),
      quorum,
    };
  }

  private async fetchAttendees(
    organizationId: string,
    assemblyId: string,
  ): Promise<AssemblyAttendee[]> {
    const records = await this.prisma.assemblyAttendance.findMany({
      where: { organizationId, assemblyId },
      include: {
        membership: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            career: {
              select: {
                code: true,
              },
            },
          },
        },
      },
      orderBy: { checkedInAt: 'desc' },
    });

    return records.map((r) => ({
      id: r.id,
      membershipId: r.membershipId,
      fullName: `${r.membership.user.firstName} ${r.membership.user.lastName}`,
      email: r.membership.user.email,
      studentIdentifier: r.membership.studentIdentifier,
      careerCode: r.membership.career?.code ?? null,
      checkedInAt: r.checkedInAt.toISOString(),
      method: r.method,
    }));
  }

  private computeQuorumFromCounts(
    assembly: Assembly,
    attendeesCount: number,
    eligibleVoters: number,
    latestCheckIn: QuorumLatestCheckIn | null,
  ): QuorumSnapshot {
    const quorumRequiredCount =
      eligibleVoters > 0
        ? Math.max(1, Math.ceil((eligibleVoters * assembly.quorumPercentage) / 100))
        : 0;
    const attendancePercentage =
      eligibleVoters > 0 ? Number(((attendeesCount / eligibleVoters) * 100).toFixed(2)) : 0;

    return {
      assemblyId: assembly.id,
      organizationId: assembly.organizationId,
      status: assembly.status,
      attendeesCount,
      eligibleVoters,
      quorumRequiredCount,
      quorumPercentage: assembly.quorumPercentage,
      attendancePercentage,
      quorumReached:
        eligibleVoters > 0 ? attendeesCount >= quorumRequiredCount : attendeesCount > 0,
      latestCheckIn,
    };
  }

  private mapAssemblySummary(
    assembly: Assembly,
    quorum: QuorumSnapshot,
    myCheckedInAt: Date | null,
  ): AssemblySummary {
    return {
      id: assembly.id,
      organizationId: assembly.organizationId,
      title: assembly.title,
      description: assembly.description,
      location: assembly.location,
      status: assembly.status,
      scheduledAt: assembly.scheduledAt.toISOString(),
      openedAt: assembly.openedAt?.toISOString() ?? null,
      closedAt: assembly.closedAt?.toISOString() ?? null,
      quorumPercentage: assembly.quorumPercentage,
      qrRotationSeconds: assembly.qrRotationSeconds,
      hasCheckedIn: myCheckedInAt !== null,
      myCheckedInAt: myCheckedInAt?.toISOString() ?? null,
      quorum,
    };
  }
}
