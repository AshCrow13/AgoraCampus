import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  DOCUMENT_CATEGORIES,
  type DocumentCategory,
  type DocumentItem,
  type DocumentPresignedResponse,
} from '@agora/shared';
import type { Request, Response } from 'express';

import { CurrentTenant, CurrentUser, Roles } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import { RolesGuard } from '../common/auth/roles.guard';
import { TenantGuard } from '../common/auth/tenant.guard';
import type { AuthenticatedUser, TenantContext } from '../common/auth/types';
import { DocumentsService, type UploadedFileLike } from './documents.service';
import { UploadDocumentDto } from './dto/document.dto';

const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

@ApiTags('Documents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard)
@Controller('organizations/:organizationId/documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar documentos del Centro de Estudiantes' })
  list(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Query('category') category?: string,
  ): Promise<DocumentItem[]> {
    const validCategory = DOCUMENT_CATEGORIES.includes(category as DocumentCategory)
      ? (category as DocumentCategory)
      : undefined;
    return this.documentsService.listDocuments(
      organizationId,
      user,
      tenant.membership,
      validCategory,
    );
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN', 'VOCALIA')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_DOCUMENT_BYTES },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Subir documento a S3/MinIO (optimización y thumbnail WebP con Sharp para imágenes)',
  })
  upload(
    @Param('organizationId') organizationId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Req() req: Request,
  ): Promise<DocumentItem> {
    return this.documentsService.uploadDocument(organizationId, user, dto, file, req.ip);
  }

  @Get(':documentId/presigned-url')
  @ApiOperation({ summary: 'Generar URL prefirmada S3/MinIO de descarga (y thumbnail si aplica)' })
  getPresignedUrl(
    @Param('organizationId') organizationId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
  ): Promise<DocumentPresignedResponse> {
    return this.documentsService.getPresignedUrls(
      organizationId,
      documentId,
      user,
      tenant.membership,
    );
  }

  @Get(':documentId/download')
  @ApiOperation({ summary: 'Descargar documento directamente desde S3/MinIO con SHA-256' })
  async download(
    @Param('organizationId') organizationId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @CurrentTenant() tenant: TenantContext,
    @Res() res: Response,
  ): Promise<void> {
    const file = await this.documentsService.downloadDocument(
      organizationId,
      documentId,
      user,
      tenant.membership,
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('X-Content-SHA256', file.sha256);
    res.setHeader('Access-Control-Expose-Headers', 'X-Content-SHA256, Content-Disposition');
    res.send(file.buffer);
  }

  @Delete(':documentId')
  @UseGuards(RolesGuard)
  @Roles('ORG_ADMIN')
  @ApiOperation({ summary: 'Eliminar documento y sus objetos en S3/MinIO (ORG_ADMIN)' })
  remove(
    @Param('organizationId') organizationId: string,
    @Param('documentId') documentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<{ deleted: true }> {
    return this.documentsService.deleteDocument(organizationId, documentId, user.id, req.ip);
  }
}
