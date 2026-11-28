import { organizationAnalyticsSchema } from '@agora/shared';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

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

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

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
});
