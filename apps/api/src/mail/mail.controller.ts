import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { MailBroadcastItem } from '@agora/shared';
import type { Request } from 'express';

import { CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser } from '../common/auth/types';
import { CreateMailBroadcastDto } from './dto/mail.dto';
import { MailService } from './mail.service';

@ApiTags('Mail')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Roles('ORG_ADMIN', 'VOCALIA')
@Controller('organizations/:organizationId/mail')
export class MailController {
  constructor(private readonly mailService: MailService) {}

  @Get('broadcasts')
  @ApiOperation({ summary: 'Listar envíos masivos de correo del CEE (ORG_ADMIN o VOCALIA)' })
  list(@Param('organizationId') organizationId: string): Promise<MailBroadcastItem[]> {
    return this.mailService.listBroadcasts(organizationId);
  }

  @Post('broadcasts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Encolar envío de correos en lote vía BullMQ y SMTP' })
  create(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateMailBroadcastDto,
    @Req() req: Request,
  ): Promise<MailBroadcastItem> {
    return this.mailService.createBroadcast(organizationId, user.id, dto, req.ip);
  }
}
