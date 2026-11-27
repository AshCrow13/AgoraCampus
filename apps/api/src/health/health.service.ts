import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { HealthCheckDetail, HealthResponse, LivenessResponse } from '@agora/shared';
import Redis from 'ioredis';

import type { EnvConfig } from '../config/env.schema';
import { PrismaService } from '../prisma/prisma.service';

const HEALTH_CHECK_TIMEOUT_MS = 1500;

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  getLiveness(): LivenessResponse {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }

  async getHealth(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([this.checkDatabase(), this.checkRedis()]);
    const allUp = database.status === 'up' && redis.status === 'up';

    return {
      status: allUp ? 'ok' : 'degraded',
      service: 'agora-campus-api',
      version: process.env.npm_package_version ?? '0.1.0',
      environment: this.configService.get('NODE_ENV', { infer: true }),
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      checks: {
        database,
        redis,
      },
    };
  }

  private async checkDatabase(): Promise<HealthCheckDetail> {
    const startedAt = Date.now();
    try {
      await this.withTimeout(this.prisma.$queryRaw`SELECT 1`, HEALTH_CHECK_TIMEOUT_MS);
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        message: error instanceof Error ? error.message : 'Database healthcheck failed',
      };
    }
  }

  private async checkRedis(): Promise<HealthCheckDetail> {
    const startedAt = Date.now();
    const redisUrl = this.configService.get('REDIS_URL', { infer: true });
    const client = new Redis(redisUrl, {
      lazyConnect: true,
      connectTimeout: HEALTH_CHECK_TIMEOUT_MS,
      maxRetriesPerRequest: 0,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    // Prevent unhandled error event from crashing the process when Redis is down.
    client.on('error', () => undefined);

    try {
      await this.withTimeout(
        client.connect().then(() => client.ping()),
        HEALTH_CHECK_TIMEOUT_MS,
      );
      return {
        status: 'up',
        latencyMs: Date.now() - startedAt,
      };
    } catch (error) {
      return {
        status: 'down',
        latencyMs: Date.now() - startedAt,
        message: error instanceof Error ? error.message : 'Redis healthcheck failed',
      };
    } finally {
      client.disconnect();
    }
  }

  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
    } finally {
      if (timer) {
        clearTimeout(timer);
      }
    }
  }
}
