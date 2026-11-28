import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import type {
  ElectionDetail,
  ElectionMinutesResponse,
  ElectionSummary,
  VerifyReceiptResponse,
  VoteReceiptResponse,
} from '@agora/shared';
import type { Request, Response } from 'express';

import { CurrentTenant, CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser, TenantContext } from '../common/auth/types';
import { CastVoteDto, CreateElectionDto } from './dto/election.dto';
import { ElectionsService } from './elections.service';

@ApiTags('Elections')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/elections')
export class ElectionsController {
  constructor(private readonly electionsService: ElectionsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar votaciones del Centro de Estudiantes activo' })
  list(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ElectionSummary[]> {
    return this.electionsService.listElections(organizationId, user, tenant.membership);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN')
  @ApiOperation({ summary: 'Crear una nueva votación en estado DRAFT (ORG_ADMIN)' })
  create(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateElectionDto,
  ): Promise<ElectionDetail> {
    return this.electionsService.createElection(organizationId, user.id, dto);
  }

  @Get(':electionId')
  @ApiOperation({ summary: 'Obtener detalle de una votación y resultados si está cerrada' })
  getOne(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<ElectionDetail> {
    return this.electionsService.getElectionDetail(
      organizationId,
      electionId,
      user,
      tenant.membership,
    );
  }

  @Post(':electionId/open')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN')
  @ApiOperation({
    summary: 'Abrir votación y programar cierre automático vía BullMQ delayed job (ORG_ADMIN)',
  })
  open(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Req() req: Request,
  ): Promise<ElectionDetail> {
    return this.electionsService.openElection(
      organizationId,
      electionId,
      user,
      tenant.membership,
      req.ip,
    );
  }

  @Post(':electionId/close')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN')
  @ApiOperation({ summary: 'Cerrar votación manualmente y generar Acta PDF con SHA-256' })
  async close(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Req() req: Request,
  ): Promise<ElectionDetail> {
    const result = await this.electionsService.closeElection(
      organizationId,
      electionId,
      'MANUAL',
      user,
      tenant.membership,
      req.ip,
    );
    return result!;
  }

  @Post(':electionId/vote')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Emitir voto secreto en transacción atómica (VotingReceipt separado de Ballot)',
  })
  castVote(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CastVoteDto,
  ): Promise<VoteReceiptResponse> {
    return this.electionsService.castVote(organizationId, electionId, tenant.membership, dto);
  }

  @Get(':electionId/receipts/verify')
  @ApiOperation({ summary: 'Verificar existencia de un comprobante de votación (receiptCode)' })
  verifyReceipt(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @Query('code') code = '',
  ): Promise<VerifyReceiptResponse> {
    return this.electionsService.verifyReceipt(organizationId, electionId, code);
  }

  @Get(':electionId/minutes')
  @ApiOperation({ summary: 'Obtener metadatos, hash SHA-256 y URL prefirmada del Acta PDF' })
  getMinutes(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
  ): Promise<ElectionMinutesResponse> {
    return this.electionsService.getMinutesMetadata(organizationId, electionId);
  }

  @Get(':electionId/minutes/download')
  @ApiProduces('application/pdf')
  @ApiOperation({ summary: 'Descargar Acta PDF oficial verificable desde S3/MinIO' })
  async downloadMinutes(
    @Param('organizationId') organizationId: string,
    @Param('electionId') electionId: string,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.electionsService.downloadMinutesPdf(organizationId, electionId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('X-Content-SHA256', file.sha256);
    res.setHeader('Access-Control-Expose-Headers', 'X-Content-SHA256, Content-Disposition');
    res.send(file.buffer);
  }
}
