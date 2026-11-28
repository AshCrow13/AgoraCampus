import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { OrganizationAnalytics } from '@agora/shared';

import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import { AnalyticsService } from './analytics.service';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener KPIs y series analíticas del Centro de Estudiantes activo' })
  getOrganizationAnalytics(
    @Param('organizationId') organizationId: string,
  ): Promise<OrganizationAnalytics> {
    return this.analyticsService.getOrganizationAnalytics(organizationId);
  }
}
