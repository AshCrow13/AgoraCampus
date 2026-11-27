import { healthResponseSchema } from '@agora/shared';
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
});
