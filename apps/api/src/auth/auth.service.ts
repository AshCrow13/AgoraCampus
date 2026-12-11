import { createHmac, randomBytes, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthResponse, AuthUser, DemoAccountsResponse } from '@agora/shared';
import * as bcrypt from 'bcryptjs';

import type { JwtPayload } from '../common/auth/types';
import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { DEMO_ACCOUNTS, parseDurationToMs } from './auth.constants';
import type { LoginDto, RegisterDto } from './dto/auth.dto';

export interface RequestMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthTokenBundle {
  auth: AuthResponse;
  refreshToken: string;
  refreshMaxAgeMs: number;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  async register(dto: RegisterDto, meta: RequestMeta = {}): Promise<AuthTokenBundle> {
    const email = dto.email.trim().toLowerCase();
    const organization = await this.prisma.organization.findUnique({
      where: { slug: dto.organizationSlug.trim() },
    });

    if (!organization || !organization.isActive) {
      throw new NotFoundException('Centro de Estudiantes no encontrado o inactivo');
    }

    const emailDomain = email.split('@')[1]?.toLowerCase() ?? '';
    if (
      organization.allowedDomains.length > 0 &&
      !organization.allowedDomains.map((d) => d.toLowerCase()).includes(emailDomain)
    ) {
      throw new BadRequestException(
        `El dominio @${emailDomain} no está habilitado para ${organization.name}. Dominios permitidos: ${organization.allowedDomains.join(', ')}`,
      );
    }

    if (dto.careerId) {
      const career = await this.prisma.career.findFirst({
        where: { id: dto.careerId, organizationId: organization.id, isActive: true },
      });
      if (!career) {
        throw new BadRequestException('La carrera seleccionada no pertenece a esta organización');
      }
    }

    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      throw new ConflictException('Ya existe una cuenta registrada con este correo');
    }

    const normalizedIdentifier = dto.studentIdentifier?.trim();
    if (normalizedIdentifier) {
      const existingIdentifier = await this.prisma.membership.findUnique({
        where: {
          organizationId_studentIdentifier: {
            organizationId: organization.id,
            studentIdentifier: normalizedIdentifier,
          },
        },
      });
      if (existingIdentifier) {
        throw new ConflictException(
          `El ${organization.identifierLabel} ingresado ya está registrado en esta organización`,
        );
      }
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          isSuperAdmin: false,
          isActive: true,
        },
      });

      await tx.membership.create({
        data: {
          organizationId: organization.id,
          userId: user.id,
          careerId: dto.careerId ?? null,
          role: 'STUDENT',
          studentIdentifier: normalizedIdentifier ?? null,
          isActive: true,
        },
      });

      return user;
    });

    return this.issueSessionTokens(createdUser.id, meta);
  }

  async login(dto: LoginDto, meta: RequestMeta = {}): Promise<AuthTokenBundle> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const passwordMatches = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    return this.issueSessionTokens(user.id, meta);
  }

  async refresh(rawToken: string | undefined, meta: RequestMeta = {}): Promise<AuthTokenBundle> {
    if (!rawToken || rawToken.trim().length === 0) {
      throw new UnauthorizedException('Refresh token ausente');
    }

    const tokenHash = this.hashToken(rawToken);
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Refresh token inválido');
    }

    if (storedToken.revokedAt !== null) {
      // Reuse detected: revoke every active token in this rotation family.
      await this.prisma.refreshToken.updateMany({
        where: { familyId: storedToken.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (storedToken.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expirado');
    }

    if (!storedToken.user.isActive) {
      throw new UnauthorizedException('Usuario inactivo');
    }

    const nextRawToken = this.generateOpaqueToken();
    const nextTokenHash = this.hashToken(nextRawToken);
    const refreshMaxAgeMs = this.getRefreshMaxAgeMs();
    const expiresAt = new Date(Date.now() + refreshMaxAgeMs);

    let raceDetected = false;
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.refreshToken.updateMany({
        where: { id: storedToken.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (claimed.count === 0) {
        raceDetected = true;
        return;
      }

      const replacement = await tx.refreshToken.create({
        data: {
          userId: storedToken.userId,
          tokenHash: nextTokenHash,
          familyId: storedToken.familyId,
          expiresAt,
          userAgent: meta.userAgent ?? null,
          ipAddress: meta.ipAddress ?? null,
        },
      });

      await tx.refreshToken.update({
        where: { id: storedToken.id },
        data: {
          replacedById: replacement.id,
        },
      });
    });

    if (raceDetected) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: storedToken.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    const authUser = await this.getMe(storedToken.userId);
    const accessToken = await this.signAccessToken(authUser);

    return {
      auth: {
        accessToken,
        user: authUser,
      },
      refreshToken: nextRawToken,
      refreshMaxAgeMs,
    };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken || rawToken.trim().length === 0) {
      return;
    }

    const tokenHash = this.hashToken(rawToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async getMe(userId: string): Promise<AuthUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        memberships: {
          where: {
            isActive: true,
            organization: { isActive: true },
          },
          include: {
            organization: true,
            career: true,
          },
          orderBy: { joinedAt: 'asc' },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('Usuario no encontrado o inactivo');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isSuperAdmin: user.isSuperAdmin,
      memberships: user.memberships.map((m) => ({
        membershipId: m.id,
        organizationId: m.organizationId,
        organizationSlug: m.organization.slug,
        organizationName: m.organization.name,
        organizationShortName: m.organization.shortName,
        role: m.role,
        careerId: m.careerId,
        careerName: m.career?.name ?? null,
        studentIdentifier: m.studentIdentifier,
        branding: {
          primaryColor: m.organization.primaryColor,
          secondaryColor: m.organization.secondaryColor,
          logoUrl: m.organization.logoUrl,
        },
      })),
    };
  }

  getDemoAccounts(): DemoAccountsResponse {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    const demoMode = this.configService.get('DEMO_MODE', { infer: true });
    const allowShowcase = Boolean(this.configService.get('ALLOW_SHOWCASE_DEMO', { infer: true }));
    const enabled = demoMode && (nodeEnv !== 'production' || allowShowcase);

    return {
      enabled,
      accounts: enabled ? DEMO_ACCOUNTS : [],
    };
  }

  private async issueSessionTokens(userId: string, meta: RequestMeta): Promise<AuthTokenBundle> {
    const authUser = await this.getMe(userId);
    const accessToken = await this.signAccessToken(authUser);
    const rawRefreshToken = this.generateOpaqueToken();
    const tokenHash = this.hashToken(rawRefreshToken);
    const refreshMaxAgeMs = this.getRefreshMaxAgeMs();
    const expiresAt = new Date(Date.now() + refreshMaxAgeMs);

    await this.prisma.refreshToken.create({
      data: {
        userId: authUser.id,
        tokenHash,
        familyId: randomUUID(),
        expiresAt,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
      },
    });

    return {
      auth: {
        accessToken,
        user: authUser,
      },
      refreshToken: rawRefreshToken,
      refreshMaxAgeMs,
    };
  }

  private signAccessToken(user: AuthUser): Promise<string> {
    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
    };
    return this.jwtService.signAsync(payload);
  }

  private getRefreshMaxAgeMs(): number {
    const expr = this.configService.get('JWT_REFRESH_EXPIRES_IN', { infer: true });
    return parseDurationToMs(expr);
  }

  private generateOpaqueToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashToken(rawToken: string): string {
    const refreshSecret = this.configService.get('JWT_REFRESH_SECRET', { infer: true });
    return createHmac('sha256', refreshSecret).update(rawToken).digest('hex');
  }
}
