import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import Redis from 'ioredis';

import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';
import { HealthService } from './health.service';

jest.mock('ioredis');

const MockRedis = Redis as jest.MockedClass<typeof Redis>;

describe('HealthService', () => {
  let service: HealthService;
  let prismaMock: { $queryRaw: jest.Mock };
  let redisInstanceMock: {
    on: jest.Mock;
    connect: jest.Mock;
    ping: jest.Mock;
    disconnect: jest.Mock;
  };

  beforeEach(async () => {
    prismaMock = {
      $queryRaw: jest.fn(),
    };

    redisInstanceMock = {
      on: jest.fn(),
      connect: jest.fn(),
      ping: jest.fn(),
      disconnect: jest.fn(),
    };

    MockRedis.mockImplementation(() => redisInstanceMock as unknown as Redis);

    const moduleRef = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: prismaMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: keyof EnvConfig) => {
              if (key === 'NODE_ENV') return 'test';
              if (key === 'REDIS_URL') return 'redis://localhost:6379';
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    service = moduleRef.get(HealthService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('returns ok for liveness', () => {
    const result = service.getLiveness();

    expect(result.status).toBe('ok');
    expect(Number.isNaN(Date.parse(result.timestamp))).toBe(false);
  });

  it('returns status ok when database and redis are up', async () => {
    prismaMock.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
    redisInstanceMock.connect.mockResolvedValue(undefined);
    redisInstanceMock.ping.mockResolvedValue('PONG');

    const result = await service.getHealth();

    expect(result.status).toBe('ok');
    expect(result.service).toBe('agora-campus-api');
    expect(result.checks.database.status).toBe('up');
    expect(result.checks.redis.status).toBe('up');
    expect(redisInstanceMock.disconnect).toHaveBeenCalledTimes(1);
  });

  it('returns status degraded when database is down', async () => {
    prismaMock.$queryRaw.mockRejectedValue(new Error('DB connection refused'));
    redisInstanceMock.connect.mockResolvedValue(undefined);
    redisInstanceMock.ping.mockResolvedValue('PONG');

    const result = await service.getHealth();

    expect(result.status).toBe('degraded');
    expect(result.checks.database.status).toBe('down');
    expect(result.checks.database.message).toContain('DB connection refused');
    expect(result.checks.redis.status).toBe('up');
    expect(redisInstanceMock.disconnect).toHaveBeenCalledTimes(1);
  });
});
