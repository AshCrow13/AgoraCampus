import { createHash } from 'node:crypto';

import { organizationAnalyticsSchema } from '@agora/shared';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';

describe('Agora Campus API (E2E)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let uachOrgId = '';
  let medOrgId = '';
  let adminAccessToken = '';
  let studentAccessToken = '';
  let vocaliaAccessToken = '';

  const createdActivityIds: string[] = [];
  const createdFeedbackIds: string[] = [];
  const createdElectionIds: string[] = [];
  const createdAssemblyIds: string[] = [];
  const inMemoryObjects = new Map<string, Buffer>();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StorageService)
      .useValue({
        uploadBuffer: async (key: string, buffer: Buffer) => {
          inMemoryObjects.set(key, buffer);
          const sha256 = createHash('sha256').update(buffer).digest('hex');
          return { key, sha256 };
        },
        getPresignedDownloadUrl: async (key: string) =>
          `https://in-memory-storage.local/${encodeURIComponent(key)}`,
        getObjectBuffer: async (key: string) => {
          const buffer = inMemoryObjects.get(key);
          if (!buffer) {
            throw new Error(`Missing in-memory object: ${key}`);
          }
          return buffer;
        },
        deleteObject: async (key: string) => {
          inMemoryObjects.delete(key);
        },
      })
      .compile();

    app = moduleRef.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );

    await app.init();
    prisma = app.get(PrismaService);

    const [uachOrg, medOrg] = await Promise.all([
      prisma.organization.findUnique({ where: { slug: 'cee-inf-uach' } }),
      prisma.organization.findUnique({ where: { slug: 'cee-med-usur' } }),
    ]);

    if (!uachOrg || !medOrg) {
      throw new Error('Seed organizations (cee-inf-uach, cee-med-usur) are required for E2E tests');
    }

    uachOrgId = uachOrg.id;
    medOrgId = medOrg.id;

    const server = app.getHttpServer();

    const [studentRes, vocaliaRes] = await Promise.all([
      request(server).post('/api/v1/auth/login').send({
        email: 'estudiante@alumnos.uach.cl',
        password: 'AgoraDemo2026!',
      }),
      request(server).post('/api/v1/auth/login').send({
        email: 'vocalia@alumnos.uach.cl',
        password: 'AgoraDemo2026!',
      }),
    ]);

    studentAccessToken = studentRes.body.accessToken as string;
    vocaliaAccessToken = vocaliaRes.body.accessToken as string;
  });

  afterAll(async () => {
    if (prisma) {
      if (createdFeedbackIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: 'FeedbackSubmission',
            entityId: { in: createdFeedbackIds },
          },
        });
        await prisma.feedbackSubmission.deleteMany({
          where: { id: { in: createdFeedbackIds } },
        });
      }

      if (createdActivityIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: 'Activity',
            entityId: { in: createdActivityIds },
          },
        });
        await prisma.activity.deleteMany({
          where: { id: { in: createdActivityIds } },
        });
      }

      if (createdElectionIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: 'Election',
            entityId: { in: createdElectionIds },
          },
        });
        await prisma.election.deleteMany({
          where: { id: { in: createdElectionIds } },
        });
      }

      if (createdAssemblyIds.length > 0) {
        await prisma.auditLog.deleteMany({
          where: {
            entityType: 'Assembly',
            entityId: { in: createdAssemblyIds },
          },
        });
        await prisma.assembly.deleteMany({
          where: { id: { in: createdAssemblyIds } },
        });
      }
    }

    if (app) {
      await app.close();
    }
  });

  it('GET /api/v1/health reports PostgreSQL and Redis operational', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    expect(res.body.status).toBe('ok');
    expect(res.body.checks.database.status).toBe('up');
    expect(res.body.checks.redis.status).toBe('up');
  });

  it('authenticates via login, rotates HttpOnly refresh cookie, and returns /auth/me', async () => {
    const server = app.getHttpServer();
    const loginRes = await request(server)
      .post('/api/v1/auth/login')
      .send({
        email: 'presidencia@alumnos.uach.cl',
        password: 'AgoraDemo2026!',
      })
      .expect(200);

    expect(loginRes.body.accessToken).toEqual(expect.any(String));
    const setCookies = loginRes.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookies?.some((cookie) => cookie.includes('HttpOnly'))).toBe(true);

    const refreshRes = await request(server)
      .post('/api/v1/auth/refresh')
      .set('Cookie', setCookies ?? [])
      .expect(200);

    adminAccessToken = refreshRes.body.accessToken as string;
    expect(adminAccessToken).toEqual(expect.any(String));

    const meRes = await request(server)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    expect(meRes.body.email).toBe('presidencia@alumnos.uach.cl');
  });

  it('blocks cross-tenant analytics access and student RBAC privilege escalation', async () => {
    const server = app.getHttpServer();

    await request(server)
      .get(`/api/v1/organizations/${medOrgId}/analytics`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(403);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/activities`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({
        title: 'Intento no autorizado',
        category: 'OTRO',
        startsAt: new Date(Date.now() + 3600_000).toISOString(),
        endsAt: new Date(Date.now() + 7200_000).toISOString(),
      })
      .expect(403);
  });

  it('returns valid OrganizationAnalytics matching @agora/shared contract', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/organizations/${uachOrgId}/analytics`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    const parsed = organizationAnalyticsSchema.parse(res.body);
    expect(parsed.organizationId).toBe(uachOrgId);
    expect(parsed.kpis.activeMembers).toBeGreaterThanOrEqual(3);
    expect(parsed.kpis.electionsCount).toBeGreaterThanOrEqual(1);
  });

  it('preserves real anonymity in feedback, allows tracking, and audits admin response', async () => {
    const server = app.getHttpServer();

    const submitRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/feedback`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({
        category: 'SUGERENCIA',
        subject: 'E2E Feedback Anónimo',
        message: 'Mensaje de prueba E2E para verificar anonimato y seguimiento.',
        isAnonymous: true,
      })
      .expect(201);

    const feedbackId = submitRes.body.id as string;
    const trackingCode = submitRes.body.trackingCode as string;
    createdFeedbackIds.push(feedbackId);

    expect(submitRes.body.author).toBeNull();
    expect(trackingCode).toMatch(/^FB-/);

    const trackRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/feedback/track`)
      .query({ code: trackingCode })
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .expect(200);

    expect(trackRes.body.found).toBe(true);
    expect(trackRes.body.subject).toBe('E2E Feedback Anónimo');

    const inboxRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/feedback`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    const foundInInbox = (inboxRes.body as Array<{ id: string; author: unknown }>).find(
      (item) => item.id === feedbackId,
    );
    expect(foundInInbox).toBeDefined();
    expect(foundInInbox?.author).toBeNull();

    await request(server)
      .patch(`/api/v1/organizations/${uachOrgId}/feedback/${feedbackId}/respond`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        status: 'RESOLVED',
        adminResponse: 'Atendido en prueba E2E.',
      })
      .expect(200);

    const auditRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/audit-logs`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    const matchingAudit = (
      auditRes.body as Array<{ action: string; entityId: string | null }>
    ).find((log) => log.action === 'FEEDBACK_RESPONDED' && log.entityId === feedbackId);
    expect(matchingAudit).toBeDefined();
  });

  it('enforces activity capacity limits across registrations', async () => {
    const server = app.getHttpServer();
    const startsAt = new Date(Date.now() + 24 * 3600_000).toISOString();
    const endsAt = new Date(Date.now() + 26 * 3600_000).toISOString();

    const createRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/activities`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        title: `Taller E2E Cupo 1 (${Date.now()})`,
        category: 'ACADEMICO',
        startsAt,
        endsAt,
        capacity: 1,
      })
      .expect(201);

    const activityId = createRes.body.id as string;
    createdActivityIds.push(activityId);

    const firstReg = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/activities/${activityId}/register`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .expect(201);

    expect(firstReg.body.remainingSpots).toBe(0);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/activities/${activityId}/register`)
      .set('Authorization', `Bearer ${vocaliaAccessToken}`)
      .expect(400);

    const unregRes = await request(server)
      .delete(`/api/v1/organizations/${uachOrgId}/activities/${activityId}/register`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .expect(200);

    expect(unregRes.body.remainingSpots).toBe(1);
  });

  it('completes secret election lifecycle: open, vote, block double vote, verify receipt, close & download SHA-256 PDF', async () => {
    const server = app.getHttpServer();
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 3600_000).toISOString();

    const createRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        title: `Elección E2E Secreta (${Date.now()})`,
        description: 'Prueba E2E de urna secreta y acta PDF',
        startsAt,
        endsAt,
        options: [
          { label: 'Opción Alpha', description: 'Primera alternativa' },
          { label: 'Opción Beta', description: 'Segunda alternativa' },
        ],
      })
      .expect(201);

    const electionId = createRes.body.id as string;
    const options = createRes.body.options as Array<{ id: string }>;
    createdElectionIds.push(electionId);
    expect(options).toHaveLength(2);

    const openRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/open`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    expect(openRes.body.status).toBe('OPEN');

    const studentVoteRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({ optionId: options[0]!.id })
      .expect(201);

    const receiptCode = studentVoteRes.body.receiptCode as string;
    expect(receiptCode).toMatch(/^AG-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({ optionId: options[1]!.id })
      .expect(409);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/vote`)
      .set('Authorization', `Bearer ${vocaliaAccessToken}`)
      .send({ optionId: options[1]!.id })
      .expect(201);

    const verifyRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/receipts/verify`)
      .query({ code: receiptCode })
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .expect(200);

    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.receiptCode).toBe(receiptCode);

    const ballots = await prisma.ballot.findMany({
      where: { electionId },
      select: { id: true },
    });
    expect(ballots).toHaveLength(2);
    for (const ballot of ballots) {
      expect(ballot.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
    }

    const closeRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/close`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    expect(closeRes.body.status).toBe('CLOSED');
    expect(closeRes.body.results.totalReceipts).toBe(2);
    expect(closeRes.body.results.totalBallots).toBe(2);
    expect(closeRes.body.results.integrityVerified).toBe(true);
    const tallySha256 = closeRes.body.tallySha256 as string;
    expect(tallySha256).toMatch(/^[a-f0-9]{64}$/);

    const pdfRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/elections/${electionId}/minutes/download`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | Uint8Array | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect(200);

    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.headers['x-content-sha256']).toBe(tallySha256);
    const pdfBuffer = pdfRes.body as Buffer;
    expect(pdfBuffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(createHash('sha256').update(pdfBuffer).digest('hex')).toBe(tallySha256);
  });

  it('completes assembly QR HMAC lifecycle: open, RBAC on qr-token, check-in, duplicate guard, and close', async () => {
    const server = app.getHttpServer();
    const scheduledAt = new Date().toISOString();

    const createRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .send({
        title: `Asamblea E2E QR (${Date.now()})`,
        description: 'Prueba E2E de QR dinámico HMAC y quórum',
        location: 'Sala E2E',
        scheduledAt,
        quorumPercentage: 30,
        qrRotationSeconds: 30,
      })
      .expect(201);

    const assemblyId = createRes.body.id as string;
    createdAssemblyIds.push(assemblyId);

    const openRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/open`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    expect(openRes.body.status).toBe('OPEN');

    await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/qr-token`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .expect(403);

    const qrRes = await request(server)
      .get(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/qr-token`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    const qrToken = qrRes.body.token as string;
    expect(qrToken).toMatch(/^v1\./);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/check-in`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({ token: 'v1.invalid.0.bad' })
      .expect(400);

    const checkInRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/check-in`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({ token: qrToken })
      .expect(201);

    expect(checkInRes.body.quorum.attendeesCount).toBe(1);
    expect(checkInRes.body.quorum.quorumReached).toBe(true);

    await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/check-in`)
      .set('Authorization', `Bearer ${studentAccessToken}`)
      .send({ token: qrToken })
      .expect(409);

    const closeRes = await request(server)
      .post(`/api/v1/organizations/${uachOrgId}/assemblies/${assemblyId}/close`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .expect(200);

    expect(closeRes.body.status).toBe('CLOSED');
  });
});
