import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { HealthCheckDetail, HealthResponse, LivenessResponse } from '@agora/shared';

export class HealthCheckDetailDto implements HealthCheckDetail {
  @ApiProperty({ enum: ['up', 'down'], example: 'up' })
  status: 'up' | 'down';

  @ApiProperty({ example: 4 })
  latencyMs: number;

  @ApiPropertyOptional({ example: 'Connection refused' })
  message?: string;
}

export class HealthChecksDto {
  @ApiProperty({ type: HealthCheckDetailDto })
  database: HealthCheckDetailDto;

  @ApiProperty({ type: HealthCheckDetailDto })
  redis: HealthCheckDetailDto;
}

export class HealthResponseDto implements HealthResponse {
  @ApiProperty({ enum: ['ok', 'degraded'], example: 'ok' })
  status: 'ok' | 'degraded';

  @ApiProperty({ example: 'agora-campus-api' })
  service: string;

  @ApiProperty({ example: '0.1.0' })
  version: string;

  @ApiProperty({ example: 'development' })
  environment: string;

  @ApiProperty({ example: '2026-11-27T23:00:00.000Z' })
  timestamp: string;

  @ApiProperty({ example: 12 })
  uptimeSeconds: number;

  @ApiProperty({ type: HealthChecksDto })
  checks: HealthChecksDto;
}

export class LivenessResponseDto implements LivenessResponse {
  @ApiProperty({ example: 'ok' })
  status: 'ok';

  @ApiProperty({ example: '2026-11-27T23:00:00.000Z' })
  timestamp: string;
}
