import { createHash, createHmac } from 'node:crypto';

import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';

import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

jest.mock('bcryptjs', () => ({
  hash: jest.fn(),
  compare: jest.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let prismaMock: {
    organization: { findUnique: jest.Mock };
    career: { findFirst: jest.Mock };
    user: { findUnique: jest.Mock; create: jest.Mock };
    membership: { findUnique: jest.Mock; create: jest.Mock };
    refreshToken: {
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let jwtServiceMock: { signAsync: jest.Mock };
  let configValues: Record<string, unknown>;

  const sampleUserWithMembership = {
    id: 'user-1',
    email: 'estudiante@alumnos.uach.cl',
    firstName: 'Diego',
    lastName: 'Muñoz',
    isSuperAdmin: false,
    isActive: true,
    memberships: [
      {
        id: 'mem-1',
        organizationId: 'org-1',
        role: 'STUDENT',
        careerId: 'car-1',
        studentIdentifier: '21.309.442-K',
        organization: {
          slug: 'cee-inf-uach',
          name: 'CEE Informática',
          shortName: 'CEE Inf',
          primaryColor: '#1e3a8a',
          secondaryColor: '#0f766e',
          logoUrl: null,
        },
        career: {
          name: 'Ingeniería Civil en Informática',
        },
      },
    ],
  };

  beforeEach(async () => {
    configValues = {
      NODE_ENV: 'development',
      DEMO_MODE: true,
      JWT_REFRESH_EXPIRES_IN: '7d',
      JWT_REFRESH_SECRET: 'test-refresh-secret-minimum-32-chars',
    };

    prismaMock = {
      organization: { findUnique: jest.fn() },
      career: { findFirst: jest.fn() },
      user: { findUnique: jest.fn(), create: jest.fn() },
      membership: { findUnique: jest.fn(), create: jest.fn() },
      refreshToken: {
        findUnique: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
      },
      $transaction: jest.fn(async (cb: (tx: unknown) => Promise<unknown>) => cb(prismaMock)),
    };

    jwtServiceMock = {
      signAsync: jest.fn().mockResolvedValue('signed-access-jwt'),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: JwtService, useValue: jwtServiceMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: keyof EnvConfig) => configValues[key]),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('registers a student when email domain and career belong to organization', async () => {
    prismaMock.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      slug: 'cee-inf-uach',
      name: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl'],
      identifierLabel: 'RUT',
      isActive: true,
    });
    prismaMock.career.findFirst.mockResolvedValue({ id: 'car-1', organizationId: 'org-1' });
    prismaMock.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(sampleUserWithMembership);
    prismaMock.membership.findUnique.mockResolvedValue(null);
    (bcrypt.hash as jest.Mock).mockResolvedValue('hashed-password');
    prismaMock.user.create.mockResolvedValue({ id: 'user-1' });
    prismaMock.membership.create.mockResolvedValue({ id: 'mem-1' });
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const bundle = await service.register({
      organizationSlug: 'cee-inf-uach',
      email: 'Estudiante@alumnos.uach.cl',
      password: 'Password123',
      firstName: 'Diego',
      lastName: 'Muñoz',
      careerId: 'car-1',
      studentIdentifier: '21.309.442-K',
    });

    expect(bundle.auth.accessToken).toBe('signed-access-jwt');
    expect(bundle.auth.user.email).toBe('estudiante@alumnos.uach.cl');
    expect(bundle.refreshToken.length).toBeGreaterThan(20);
    expect(prismaMock.refreshToken.create).toHaveBeenCalledTimes(1);
  });

  it('rejects registration when email domain is not allowed by organization', async () => {
    prismaMock.organization.findUnique.mockResolvedValue({
      id: 'org-1',
      slug: 'cee-inf-uach',
      name: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl'],
      identifierLabel: 'RUT',
      isActive: true,
    });

    await expect(
      service.register({
        organizationSlug: 'cee-inf-uach',
        email: 'persona@gmail.com',
        password: 'Password123',
        firstName: 'Diego',
        lastName: 'Muñoz',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects login with invalid password', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'estudiante@alumnos.uach.cl',
      passwordHash: 'hashed',
      isActive: true,
    });
    (bcrypt.compare as jest.Mock).mockResolvedValue(false);

    await expect(
      service.login({ email: 'estudiante@alumnos.uach.cl', password: 'wrong' }),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rotates refresh token cleanly when valid', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', isActive: true },
    });
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-2' });
    prismaMock.refreshToken.update.mockResolvedValue({ id: 'rt-1' });
    prismaMock.user.findUnique.mockResolvedValue(sampleUserWithMembership);

    const result = await service.refresh('raw-valid-token');

    expect(result.auth.accessToken).toBe('signed-access-jwt');
    expect(result.refreshToken).not.toBe('raw-valid-token');
    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'rt-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(prismaMock.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'rt-1' },
        data: expect.objectContaining({ replacedById: 'rt-2' }),
      }),
    );
  });

  it('detects concurrent race during refresh rotation and revokes token family', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-race',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', isActive: true },
    });
    prismaMock.refreshToken.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    await expect(service.refresh('concurrent-token')).rejects.toThrow(
      'Refresh token reuse detected',
    );

    expect(prismaMock.refreshToken.create).not.toHaveBeenCalled();
    expect(prismaMock.refreshToken.updateMany).toHaveBeenLastCalledWith({
      where: { familyId: 'fam-race', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('hashes refresh tokens using HMAC-SHA256 with JWT_REFRESH_SECRET instead of plain SHA-256', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', isActive: true },
    });
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-2' });
    prismaMock.refreshToken.update.mockResolvedValue({ id: 'rt-1' });
    prismaMock.user.findUnique.mockResolvedValue(sampleUserWithMembership);

    const result = await service.refresh('raw-valid-token');
    const expectedHmac = createHmac('sha256', 'test-refresh-secret-minimum-32-chars')
      .update(result.refreshToken)
      .digest('hex');
    const plainSha256 = createHash('sha256').update(result.refreshToken).digest('hex');

    expect(prismaMock.refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tokenHash: expectedHmac }),
      }),
    );
    expect(expectedHmac).not.toBe(plainSha256);
  });

  it('revokes entire refresh token family on reuse detection', async () => {
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      familyId: 'fam-compromised',
      revokedAt: new Date(Date.now() - 10_000),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', isActive: true },
    });

    await expect(service.refresh('reused-token')).rejects.toThrow('Refresh token reuse detected');

    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-compromised', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('hides demo accounts in production', () => {
    configValues.NODE_ENV = 'production';
    configValues.DEMO_MODE = false;

    const result = service.getDemoAccounts();

    expect(result).toEqual({ enabled: false, accounts: [] });
  });

  it('exposes demo accounts in production only when DEMO_MODE and ALLOW_SHOWCASE_DEMO are enabled', () => {
    configValues.NODE_ENV = 'production';
    configValues.DEMO_MODE = true;
    configValues.ALLOW_SHOWCASE_DEMO = true;

    const result = service.getDemoAccounts();

    expect(result.enabled).toBe(true);
    expect(result.accounts.length).toBeGreaterThan(0);
  });
});
