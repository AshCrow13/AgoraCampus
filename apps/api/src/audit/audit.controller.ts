import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuditLogItem } from '@agora/shared';

import { Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import { AuditService } from './audit.service';

@ApiTags('Audit')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Roles('ORG_ADMIN', 'VOCALIA')
@Controller('organizations/:organizationId/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'Listar bitácora de auditoría del CEE (ORG_ADMIN o VOCALIA)' })
  list(
    @Param('organizationId') organizationId: string,
    @Query('limit') limit?: string,
  ): Promise<AuditLogItem[]> {
    const parsedLimit = limit ? Number(limit) : 50;
    return this.auditService.listByOrganization(
      organizationId,
      Number.isFinite(parsedLimit) ? parsedLimit : 50,
    );
  }
}
