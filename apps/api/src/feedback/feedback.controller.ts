import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FeedbackItem, FeedbackTrackResponse } from '@agora/shared';
import type { Request } from 'express';

import { CurrentTenant, CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser, TenantContext } from '../common/auth/types';
import { CreateFeedbackDto, RespondFeedbackDto } from './dto/feedback.dto';
import { FeedbackService } from './feedback.service';

@ApiTags('Feedback')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/feedback')
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Enviar feedback (anónimo real o identificado) y obtener trackingCode' })
  submit(
    @Param('organizationId') organizationId: string,
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateFeedbackDto,
  ): Promise<FeedbackItem> {
    return this.feedbackService.submit(organizationId, tenant.membership, dto);
  }

  @Get('track')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiOperation({ summary: 'Consultar estado y respuesta directiva mediante trackingCode' })
  track(
    @Param('organizationId') organizationId: string,
    @Query('code') code = '',
  ): Promise<FeedbackTrackResponse> {
    return this.feedbackService.trackByCode(organizationId, code);
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Bandeja de feedback del CEE (ORG_ADMIN o VOCALIA)' })
  listInbox(@Param('organizationId') organizationId: string): Promise<FeedbackItem[]> {
    return this.feedbackService.listInbox(organizationId);
  }

  @Patch(':feedbackId/respond')
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Responder y cambiar estado de un feedback (ORG_ADMIN o VOCALIA)' })
  respond(
    @Param('organizationId') organizationId: string,
    @Param('feedbackId') feedbackId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RespondFeedbackDto,
    @Req() req: Request,
  ): Promise<FeedbackItem> {
    return this.feedbackService.respond(organizationId, feedbackId, user.id, dto, req.ip);
  }
}
