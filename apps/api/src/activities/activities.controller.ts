import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { ActivityItem } from '@agora/shared';
import type { Request } from 'express';

import { CurrentTenant, CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser, TenantContext } from '../common/auth/types';
import { ActivitiesService } from './activities.service';
import { CreateActivityDto, UpdateActivityDto } from './dto/activity.dto';

@ApiTags('Activities')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/activities')
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar actividades del Centro de Estudiantes' })
  list(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ActivityItem[]> {
    return this.activitiesService.listActivities(organizationId, user, tenant.membership);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Crear una nueva actividad (ORG_ADMIN o VOCALIA)' })
  create(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateActivityDto,
    @Req() req: Request,
  ): Promise<ActivityItem> {
    return this.activitiesService.createActivity(organizationId, user.id, dto, req.ip);
  }

  @Patch(':activityId')
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Actualizar actividad (ORG_ADMIN o VOCALIA)' })
  update(
    @Param('organizationId') organizationId: string,
    @Param('activityId') activityId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateActivityDto,
    @Req() req: Request,
  ): Promise<ActivityItem> {
    return this.activitiesService.updateActivity(
      organizationId,
      activityId,
      user.id,
      dto,
      req.ip,
    );
  }

  @Post(':activityId/register')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Inscribir al miembro autenticado en la actividad' })
  register(
    @Param('organizationId') organizationId: string,
    @Param('activityId') activityId: string,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ActivityItem> {
    return this.activitiesService.registerMember(organizationId, activityId, tenant.membership);
  }

  @Delete(':activityId/register')
  @ApiOperation({ summary: 'Cancelar inscripción en la actividad' })
  unregister(
    @Param('organizationId') organizationId: string,
    @Param('activityId') activityId: string,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ActivityItem> {
    return this.activitiesService.unregisterMember(organizationId, activityId, tenant.membership);
  }
}
