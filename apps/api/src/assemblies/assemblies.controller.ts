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
import type {
  AssemblyCheckInResponse,
  AssemblyDetail,
  AssemblyQrToken,
  AssemblySummary,
} from '@agora/shared';
import type { Request } from 'express';

import { CurrentTenant, CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser, TenantContext } from '../common/auth/types';
import { AssembliesService } from './assemblies.service';
import { AssemblyCheckInDto, CreateAssemblyDto } from './dto/assembly.dto';

@ApiTags('Assemblies')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/assemblies')
export class AssembliesController {
  constructor(private readonly assembliesService: AssembliesService) {}

  @Get()
  @ApiOperation({ summary: 'Listar asambleas de la organización con estado de quórum' })
  list(
    @Param('organizationId') organizationId: string,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<AssemblySummary[]> {
    return this.assembliesService.listAssemblies(organizationId, tenant.membership);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Programar una nueva asamblea (ORG_ADMIN o VOCALIA)' })
  create(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateAssemblyDto,
  ): Promise<AssemblyDetail> {
    return this.assembliesService.createAssembly(organizationId, user.id, dto);
  }

  @Get(':assemblyId')
  @ApiOperation({ summary: 'Obtener detalle de asamblea, quórum y asistentes (directiva)' })
  getOne(
    @Param('organizationId') organizationId: string,
    @Param('assemblyId') assemblyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<AssemblyDetail> {
    return this.assembliesService.getAssemblyDetail(
      organizationId,
      assemblyId,
      user,
      tenant.membership,
    );
  }

  @Post(':assemblyId/open')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Abrir asamblea e iniciar emisión de QR rotativo (ORG_ADMIN o VOCALIA)' })
  open(
    @Param('organizationId') organizationId: string,
    @Param('assemblyId') assemblyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Req() req: Request,
  ): Promise<AssemblyDetail> {
    return this.assembliesService.openAssembly(
      organizationId,
      assemblyId,
      user,
      tenant.membership,
      req.ip,
    );
  }

  @Post(':assemblyId/close')
  @HttpCode(HttpStatus.OK)
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Cerrar asamblea y notificar quórum final vía Socket.IO' })
  close(
    @Param('organizationId') organizationId: string,
    @Param('assemblyId') assemblyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Req() req: Request,
  ): Promise<AssemblyDetail> {
    return this.assembliesService.closeAssembly(
      organizationId,
      assemblyId,
      user,
      tenant.membership,
      req.ip,
    );
  }

  @Get(':assemblyId/qr-token')
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @ApiOperation({ summary: 'Emitir token QR dinámico firmado con HMAC-SHA256 para proyección' })
  getQrToken(
    @Param('organizationId') organizationId: string,
    @Param('assemblyId') assemblyId: string,
  ): Promise<AssemblyQrToken> {
    return this.assembliesService.getCurrentQrToken(organizationId, assemblyId);
  }

  @Post(':assemblyId/check-in')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Registrar asistencia mediante token QR rotativo firmado con HMAC' })
  checkIn(
    @Param('organizationId') organizationId: string,
    @Param('assemblyId') assemblyId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: AssemblyCheckInDto,
  ): Promise<AssemblyCheckInResponse> {
    return this.assembliesService.checkIn(
      organizationId,
      assemblyId,
      user,
      tenant.membership,
      dto,
    );
  }
}
