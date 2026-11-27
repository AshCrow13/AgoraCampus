import { HttpStatus } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { HealthResponse } from '@agora/shared';
import type { Response } from 'express';

import { HealthController } from './health.controller';
import { HealthService } from './health.service';

describe('HealthController', () => {
  let controller: HealthController;
  let healthServiceMock: {
    getLiveness: jest.Mock;
    getHealth: jest.Mock;
  };

  beforeEach(async () => {
    healthServiceMock = {
      getLiveness: jest.fn(),
      getHealth: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: HealthService, useValue: healthServiceMock }],
    }).compile();

    controller = moduleRef.get(HealthController);
  });

  it('delegates liveness probe', () => {
    const payload = { status: 'ok' as const, timestamp: '2026-11-27T23:00:00.000Z' };
    healthServiceMock.getLiveness.mockReturnValue(payload);

    expect(controller.getLiveness()).toEqual(payload);
  });

  it('sets HTTP 200 when health status is ok', async () => {
    const payload: HealthResponse = {
      status: 'ok',
      service: 'agora-campus-api',
      version: '0.1.0',
      environment: 'test',
      timestamp: '2026-11-27T23:00:00.000Z',
      uptimeSeconds: 10,
      checks: {
        database: { status: 'up', latencyMs: 2 },
        redis: { status: 'up', latencyMs: 1 },
      },
    };
    healthServiceMock.getHealth.mockResolvedValue(payload);
    const res = { status: jest.fn() } as unknown as Response;

    const result = await controller.getHealth(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(result).toEqual(payload);
  });

  it('sets HTTP 503 when health status is degraded', async () => {
    const payload: HealthResponse = {
      status: 'degraded',
      service: 'agora-campus-api',
      version: '0.1.0',
      environment: 'test',
      timestamp: '2026-11-27T23:00:00.000Z',
      uptimeSeconds: 10,
      checks: {
        database: { status: 'down', latencyMs: 5, message: 'down' },
        redis: { status: 'up', latencyMs: 1 },
      },
    };
    healthServiceMock.getHealth.mockResolvedValue(payload);
    const res = { status: jest.fn() } as unknown as Response;

    const result = await controller.getHealth(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(result).toEqual(payload);
  });
});
