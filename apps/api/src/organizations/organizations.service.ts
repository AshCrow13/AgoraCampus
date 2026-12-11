import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CareerSummary, MemberItem, OrganizationDetail } from '@agora/shared';
import { type Career, type Organization, Prisma } from '@prisma/client';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateCareerDto,
  CreateOrganizationDto,
  UpdateCareerDto,
  UpdateMembershipDto,
  UpdateOrganizationDto,
} from './dto/organization.dto';

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listPublicOrganizations(): Promise<OrganizationDetail[]> {
    const orgs = await this.prisma.organization.findMany({
      where: { isActive: true },
      include: {
        careers: {
          where: { isActive: true },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    return orgs.map((org) => this.mapOrganizationDetail(org, org.careers));
  }

  async listAllOrganizations(): Promise<OrganizationDetail[]> {
    const orgs = await this.prisma.organization.findMany({
      include: {
        careers: {
          orderBy: { name: 'asc' },
        },
        _count: {
          select: {
            memberships: true,
            careers: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return orgs.map((org) => this.mapOrganizationDetail(org, org.careers, org._count));
  }

  async createOrganization(dto: CreateOrganizationDto): Promise<OrganizationDetail> {
    const slug = dto.slug.trim().toLowerCase();
    const existing = await this.prisma.organization.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException(`Ya existe una organización con el slug "${slug}"`);
    }

    const created = await this.prisma.organization.create({
      data: {
        slug,
        name: dto.name.trim(),
        shortName: dto.shortName?.trim() || null,
        allowedDomains: dto.allowedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean),
        identifierType: dto.identifierType,
        identifierLabel: dto.identifierLabel.trim(),
        primaryColor: dto.primaryColor,
        secondaryColor: dto.secondaryColor,
        logoUrl: dto.logoUrl ?? null,
      },
      include: {
        careers: true,
        _count: {
          select: {
            memberships: true,
            careers: true,
          },
        },
      },
    });

    return this.mapOrganizationDetail(created, created.careers, created._count);
  }

  async getOrganizationById(organizationId: string): Promise<OrganizationDetail> {
    const org = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      include: {
        careers: {
          orderBy: { name: 'asc' },
        },
        _count: {
          select: {
            memberships: true,
            careers: true,
          },
        },
      },
    });

    if (!org) {
      throw new NotFoundException('Organización no encontrada');
    }

    return this.mapOrganizationDetail(org, org.careers, org._count);
  }

  async updateOrganization(
    organizationId: string,
    dto: UpdateOrganizationDto,
    actor?: Pick<AuthenticatedUser, 'id' | 'isSuperAdmin'>,
    ipAddress?: string,
  ): Promise<OrganizationDetail> {
    if (dto.isActive !== undefined && !actor?.isSuperAdmin) {
      throw new ForbiddenException('Solo SUPER_ADMIN puede activar o desactivar una organización');
    }

    await this.ensureOrganizationExists(organizationId);

    const updated = await this.prisma.organization.update({
      where: { id: organizationId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.shortName !== undefined ? { shortName: dto.shortName.trim() || null } : {}),
        ...(dto.allowedDomains !== undefined
          ? {
              allowedDomains: dto.allowedDomains.map((d) => d.trim().toLowerCase()).filter(Boolean),
            }
          : {}),
        ...(dto.identifierType !== undefined ? { identifierType: dto.identifierType } : {}),
        ...(dto.identifierLabel !== undefined
          ? { identifierLabel: dto.identifierLabel.trim() }
          : {}),
        ...(dto.primaryColor !== undefined ? { primaryColor: dto.primaryColor } : {}),
        ...(dto.secondaryColor !== undefined ? { secondaryColor: dto.secondaryColor } : {}),
        ...(dto.logoUrl !== undefined ? { logoUrl: dto.logoUrl } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
      include: {
        careers: { orderBy: { name: 'asc' } },
        _count: { select: { memberships: true, careers: true } },
      },
    });

    await this.auditService.record({
      organizationId,
      actorUserId: actor?.id ?? null,
      action: 'ORGANIZATION_UPDATED',
      entityType: 'Organization',
      entityId: updated.id,
      metadata: { updatedFields: Object.keys(dto) },
      ipAddress: ipAddress ?? null,
    });

    return this.mapOrganizationDetail(updated, updated.careers, updated._count);
  }

  async listCareers(organizationId: string): Promise<CareerSummary[]> {
    const careers = await this.prisma.career.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
    });

    return careers.map((career) => this.mapCareer(career));
  }

  async createCareer(organizationId: string, dto: CreateCareerDto): Promise<CareerSummary> {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.career.findUnique({
      where: {
        organizationId_code: {
          organizationId,
          code,
        },
      },
    });

    if (existing) {
      throw new ConflictException(`Ya existe una carrera con el código "${code}" en este CEE`);
    }

    const career = await this.prisma.career.create({
      data: {
        organizationId,
        code,
        name: dto.name.trim(),
      },
    });

    return this.mapCareer(career);
  }

  async updateCareer(
    organizationId: string,
    careerId: string,
    dto: UpdateCareerDto,
  ): Promise<CareerSummary> {
    const existing = await this.prisma.career.findFirst({
      where: { id: careerId, organizationId },
    });

    if (!existing) {
      throw new NotFoundException('Carrera no encontrada en esta organización');
    }

    const nextCode = dto.code?.trim().toUpperCase();
    if (nextCode && nextCode !== existing.code) {
      const duplicate = await this.prisma.career.findUnique({
        where: {
          organizationId_code: {
            organizationId,
            code: nextCode,
          },
        },
      });
      if (duplicate) {
        throw new ConflictException(`Ya existe una carrera con el código "${nextCode}"`);
      }
    }

    const updated = await this.prisma.career.update({
      where: { id: existing.id },
      data: {
        ...(nextCode !== undefined ? { code: nextCode } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    return this.mapCareer(updated);
  }

  async listMembers(organizationId: string): Promise<MemberItem[]> {
    const memberships = await this.prisma.membership.findMany({
      where: { organizationId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        career: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
      },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
    });

    return memberships.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.user.email,
      firstName: m.user.firstName,
      lastName: m.user.lastName,
      role: m.role,
      studentIdentifier: m.studentIdentifier,
      isActive: m.isActive,
      joinedAt: m.joinedAt.toISOString(),
      career: m.career,
    }));
  }

  async updateMembership(
    organizationId: string,
    membershipId: string,
    dto: UpdateMembershipDto,
    actorUserId?: string,
    ipAddress?: string,
  ): Promise<MemberItem> {
    const target = await this.prisma.membership.findFirst({
      where: { id: membershipId, organizationId },
    });

    if (!target) {
      throw new NotFoundException('Membresía no encontrada en esta organización');
    }

    const isRemovingAdminPrivileges =
      target.role === 'ORG_ADMIN' &&
      target.isActive &&
      ((dto.role !== undefined && dto.role !== 'ORG_ADMIN') || dto.isActive === false);

    if (isRemovingAdminPrivileges) {
      const otherActiveAdmins = await this.prisma.membership.count({
        where: {
          organizationId,
          role: 'ORG_ADMIN',
          isActive: true,
          id: { not: target.id },
        },
      });

      if (otherActiveAdmins === 0) {
        throw new BadRequestException(
          'No puedes degradar ni desactivar al último administrador activo de la organización',
        );
      }
    }

    if (dto.careerId) {
      const career = await this.prisma.career.findFirst({
        where: { id: dto.careerId, organizationId },
      });
      if (!career) {
        throw new BadRequestException('La carrera seleccionada no pertenece a esta organización');
      }
    }

    let updated;
    try {
      updated = await this.prisma.membership.update({
        where: { id: target.id },
        data: {
          ...(dto.role !== undefined ? { role: dto.role } : {}),
          ...(dto.careerId !== undefined ? { careerId: dto.careerId } : {}),
          ...(dto.studentIdentifier !== undefined
            ? { studentIdentifier: dto.studentIdentifier?.trim() || null }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
            },
          },
          career: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'El identificador estudiantil ya está registrado en esta organización',
        );
      }
      throw error;
    }

    await this.auditService.record({
      organizationId,
      actorUserId: actorUserId ?? null,
      action: 'MEMBERSHIP_UPDATED',
      entityType: 'Membership',
      entityId: updated.id,
      metadata: {
        targetUserId: updated.userId,
        previousRole: target.role,
        nextRole: updated.role,
        previousActive: target.isActive,
        nextActive: updated.isActive,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      id: updated.id,
      userId: updated.userId,
      email: updated.user.email,
      firstName: updated.user.firstName,
      lastName: updated.user.lastName,
      role: updated.role,
      studentIdentifier: updated.studentIdentifier,
      isActive: updated.isActive,
      joinedAt: updated.joinedAt.toISOString(),
      career: updated.career,
    };
  }

  private async ensureOrganizationExists(organizationId: string): Promise<void> {
    const exists = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundException('Organización no encontrada');
    }
  }

  private mapCareer(career: Career): CareerSummary {
    return {
      id: career.id,
      organizationId: career.organizationId,
      code: career.code,
      name: career.name,
      isActive: career.isActive,
    };
  }

  private mapOrganizationDetail(
    org: Organization,
    careers: Career[],
    counts?: { memberships: number; careers: number },
  ): OrganizationDetail {
    return {
      id: org.id,
      slug: org.slug,
      name: org.name,
      shortName: org.shortName,
      allowedDomains: org.allowedDomains,
      identifierType: org.identifierType,
      identifierLabel: org.identifierLabel,
      branding: {
        primaryColor: org.primaryColor,
        secondaryColor: org.secondaryColor,
        logoUrl: org.logoUrl,
      },
      isActive: org.isActive,
      careers: careers.map((career) => this.mapCareer(career)),
      ...(counts ? { counts } : {}),
    };
  }
}
