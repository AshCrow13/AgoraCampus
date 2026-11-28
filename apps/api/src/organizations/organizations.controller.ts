import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CareerSummary, MemberItem, OrganizationDetail } from '@agora/shared';
import type { Request } from 'express';

import { CurrentUser, Public, Roles, SuperAdminOnly } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser } from '../common/auth/types';
import {
  CreateCareerDto,
  CreateOrganizationDto,
  UpdateCareerDto,
  UpdateMembershipDto,
  UpdateOrganizationDto,
} from './dto/organization.dto';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organizations')
@Controller('organizations')
export class OrganizationsController {
  constructor(private readonly organizationsService: OrganizationsService) {}

  @Public()
  @Get('public')
  @ApiOperation({ summary: 'Listar Centros de Estudiantes activos y sus carreras para registro' })
  listPublic(): Promise<OrganizationDetail[]> {
    return this.organizationsService.listPublicOrganizations();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @SuperAdminOnly()
  @Get()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar todas las organizaciones SaaS (solo SUPER_ADMIN)' })
  listAll(): Promise<OrganizationDetail[]> {
    return this.organizationsService.listAllOrganizations();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @SuperAdminOnly()
  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear un nuevo Centro de Estudiantes (solo SUPER_ADMIN)' })
  create(@Body() dto: CreateOrganizationDto): Promise<OrganizationDetail> {
    return this.organizationsService.createOrganization(dto);
  }

  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get(':organizationId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener detalle de la organización activa' })
  getOne(@Param('organizationId') organizationId: string): Promise<OrganizationDetail> {
    return this.organizationsService.getOrganizationById(organizationId);
  }

  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('ORG_ADMIN')
  @Patch(':organizationId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar configuración y branding del CEE (ORG_ADMIN)' })
  update(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateOrganizationDto,
    @Req() req: Request,
  ): Promise<OrganizationDetail> {
    return this.organizationsService.updateOrganization(organizationId, dto, user.id, req.ip);
  }

  @UseGuards(JwtAuthGuard, TenantGuard)
  @Get(':organizationId/careers')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar carreras de la organización' })
  listCareers(@Param('organizationId') organizationId: string): Promise<CareerSummary[]> {
    return this.organizationsService.listCareers(organizationId);
  }

  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('ORG_ADMIN')
  @Post(':organizationId/careers')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Crear una carrera en la organización (ORG_ADMIN)' })
  createCareer(
    @Param('organizationId') organizationId: string,
    @Body() dto: CreateCareerDto,
  ): Promise<CareerSummary> {
    return this.organizationsService.createCareer(organizationId, dto);
  }

  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('ORG_ADMIN')
  @Patch(':organizationId/careers/:careerId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar una carrera de la organización (ORG_ADMIN)' })
  updateCareer(
    @Param('organizationId') organizationId: string,
    @Param('careerId') careerId: string,
    @Body() dto: UpdateCareerDto,
  ): Promise<CareerSummary> {
    return this.organizationsService.updateCareer(organizationId, careerId, dto);
  }

  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @Get(':organizationId/members')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Listar miembros del CEE (ORG_ADMIN o VOCALIA)' })
  listMembers(@Param('organizationId') organizationId: string): Promise<MemberItem[]> {
    return this.organizationsService.listMembers(organizationId);
  }

  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @Roles('ORG_ADMIN')
  @Patch(':organizationId/members/:membershipId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Actualizar rol, carrera o estado de un miembro (ORG_ADMIN)' })
  updateMembership(
    @Param('organizationId') organizationId: string,
    @Param('membershipId') membershipId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateMembershipDto,
    @Req() req: Request,
  ): Promise<MemberItem> {
    return this.organizationsService.updateMembership(
      organizationId,
      membershipId,
      dto,
      user.id,
      req.ip,
    );
  }
}
