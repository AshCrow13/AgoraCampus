import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { HealthResponse, LivenessResponse } from '@agora/shared';
import type { Response } from 'express';

import { HealthResponseDto, LivenessResponseDto } from './dto/health-response.dto';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe del servicio API' })
  @ApiOkResponse({ type: LivenessResponseDto })
  getLiveness(): LivenessResponse {
    return this.healthService.getLiveness();
  }

  @Get()
  @ApiOperation({ summary: 'Readiness probe con estado de PostgreSQL y Redis' })
  @ApiOkResponse({ type: HealthResponseDto, description: 'Todos los servicios operativos' })
  @ApiServiceUnavailableResponse({
    type: HealthResponseDto,
    description: 'Uno o más servicios dependientes están degradados',
  })
  async getHealth(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const result = await this.healthService.getHealth();
    res.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return result;
  }
}
