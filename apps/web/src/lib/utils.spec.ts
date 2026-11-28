import {
  assemblyCheckInSchema,
  castVoteSchema,
  createActivitySchema,
  createAssemblySchema,
  createElectionSchema,
  createFeedbackSchema,
  createMailBroadcastSchema,
  createOrganizationSchema,
  healthResponseSchema,
  loginSchema,
  organizationAnalyticsSchema,
  registerSchema,
} from '@agora/shared';
import { describe, expect, it } from 'vitest';

import { cn } from './utils';

describe('web utils and shared contract', () => {
  it('merges Tailwind classes with cn()', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
  });

  it('validates HealthResponse payload via @agora/shared schema', () => {
    const parsed = healthResponseSchema.parse({
      status: 'ok',
      service: 'agora-campus-api',
      version: '0.1.0',
      environment: 'test',
      timestamp: '2026-11-27T23:00:00.000Z',
      uptimeSeconds: 42,
      checks: {
        database: { status: 'up', latencyMs: 3 },
        redis: { status: 'up', latencyMs: 1 },
      },
    });

    expect(parsed.status).toBe('ok');
    expect(parsed.checks.database.status).toBe('up');
  });

  it('validates auth and organization schemas from @agora/shared', () => {
    expect(loginSchema.safeParse({ email: 'a@uach.cl', password: 'secret' }).success).toBe(true);
    expect(
      registerSchema.safeParse({
        organizationSlug: 'cee-inf-uach',
        email: 'student@alumnos.uach.cl',
        password: 'Password123',
        firstName: 'Lucas',
        lastName: 'Valdivia',
      }).success,
    ).toBe(true);
    expect(
      createOrganizationSchema.safeParse({
        slug: 'cee-derecho',
        name: 'CEE Derecho',
        allowedDomains: ['derecho.cl'],
      }).success,
    ).toBe(true);
    expect(
      createElectionSchema.safeParse({
        title: 'Consulta CEE 2026',
        endsAt: '2026-12-01T23:59:59.000Z',
        options: [{ label: 'Sí' }, { label: 'No' }],
      }).success,
    ).toBe(true);
    expect(castVoteSchema.safeParse({ optionId: 'opt-1' }).success).toBe(true);
    expect(
      createAssemblySchema.safeParse({
        title: 'Asamblea General',
        scheduledAt: '2026-12-01T18:00:00.000Z',
        quorumPercentage: 30,
        qrRotationSeconds: 30,
      }).success,
    ).toBe(true);
    expect(assemblyCheckInSchema.safeParse({ token: 'v1.asm.1.abcdef123456' }).success).toBe(true);
    expect(
      createActivitySchema.safeParse({
        title: 'Taller Docker',
        startsAt: '2026-12-01T18:00:00.000Z',
        endsAt: '2026-12-01T20:00:00.000Z',
      }).success,
    ).toBe(true);
    expect(
      createFeedbackSchema.safeParse({
        category: 'SUGERENCIA',
        subject: 'Sala de estudio',
        message: 'Propuesta de extensión horaria en época de pruebas.',
        isAnonymous: true,
      }).success,
    ).toBe(true);
    expect(
      createMailBroadcastSchema.safeParse({
        subject: 'Convocatoria',
        bodyText: 'Estimada comunidad, les invitamos a participar.',
      }).success,
    ).toBe(true);
    expect(
      organizationAnalyticsSchema.safeParse({
        organizationId: 'org-1',
        generatedAt: '2026-11-28T00:00:00.000Z',
        kpis: {
          activeMembers: 10,
          careersCount: 3,
          electionsCount: 2,
          totalVotesCast: 8,
          avgElectionParticipationPct: 40,
          assembliesCount: 1,
          quorumReachedRatePct: 100,
          activitiesCount: 2,
          totalActivityRegistrations: 5,
          documentsCount: 3,
          openFeedbackCount: 1,
          mailBroadcastsSent: 1,
        },
        membersByCareer: [{ careerCode: 'ICI', careerName: 'Informática', count: 10 }],
        membersByRole: [{ role: 'STUDENT', count: 10 }],
        electionParticipation: [],
        assemblyQuorum: [],
        feedbackByCategory: [{ category: 'SUGERENCIA', count: 1 }],
        feedbackByStatus: [{ status: 'OPEN', count: 1 }],
        activityOccupancy: [],
      }).success,
    ).toBe(true);
  });
});
