import { randomUUID } from 'node:crypto';
import path from 'node:path';

import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { DocumentCategory, DocumentItem, DocumentPresignedResponse } from '@agora/shared';
import type { Membership } from '@prisma/client';
import sharp from 'sharp';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import type { UploadDocumentDto } from './dto/document.dto';

export const ALLOWED_DOCUMENT_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PRESIGNED_TTL_SECONDS = 300;

export interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storageService: StorageService,
    private readonly auditService: AuditService,
  ) {}

  async listDocuments(
    organizationId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
    category?: DocumentCategory,
  ): Promise<DocumentItem[]> {
    const canViewPrivate =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';

    const documents = await this.prisma.document.findMany({
      where: {
        organizationId,
        ...(category ? { category } : {}),
        ...(canViewPrivate ? {} : { isPublicToMembers: true }),
      },
      include: {
        uploadedBy: {
          select: {
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }],
    });

    return documents.map((doc) => ({
      id: doc.id,
      organizationId: doc.organizationId,
      title: doc.title,
      description: doc.description,
      category: doc.category,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      sha256: doc.sha256,
      hasThumbnail: Boolean(doc.thumbnailObjectKey),
      isPublicToMembers: doc.isPublicToMembers,
      createdAt: doc.createdAt.toISOString(),
      uploadedByName: `${doc.uploadedBy.firstName} ${doc.uploadedBy.lastName}`,
    }));
  }

  async uploadDocument(
    organizationId: string,
    user: AuthenticatedUser,
    dto: UploadDocumentDto,
    file: UploadedFileLike | undefined,
    ipAddress?: string,
  ): Promise<DocumentItem> {
    if (!file || !file.buffer || file.size === 0) {
      throw new BadRequestException('Adjunta un archivo válido');
    }

    if (!ALLOWED_DOCUMENT_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException(`Tipo de archivo no permitido (${file.mimetype})`);
    }

    this.validateFileSignature(file.mimetype, file.buffer);

    const docUuid = randomUUID();
    const safeName = this.sanitizeFileName(file.originalname);
    const objectKey = `orgs/${organizationId}/documents/${docUuid}/${safeName}`;

    let mainBuffer = file.buffer;
    let thumbBuffer: Buffer | null = null;
    let thumbnailObjectKey: string | null = null;

    if (IMAGE_MIME_TYPES.has(file.mimetype)) {
      try {
        mainBuffer = await sharp(file.buffer)
          .rotate()
          .resize({ width: 1920, withoutEnlargement: true })
          .toBuffer();

        thumbBuffer = await sharp(file.buffer)
          .rotate()
          .resize({ width: 480, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
      } catch {
        throw new BadRequestException(
          'No se pudo procesar la imagen adjunta; verifica que el archivo no esté corrupto',
        );
      }
      thumbnailObjectKey = `orgs/${organizationId}/documents/${docUuid}/thumb.webp`;
    }

    const uploadedKeys: string[] = [];
    let created;
    try {
      if (thumbBuffer && thumbnailObjectKey) {
        await this.storageService.uploadBuffer(thumbnailObjectKey, thumbBuffer, 'image/webp', {
          organizationid: organizationId,
          type: 'thumbnail',
        });
        uploadedKeys.push(thumbnailObjectKey);
      }

      const uploaded = await this.storageService.uploadBuffer(
        objectKey,
        mainBuffer,
        file.mimetype,
        {
          organizationid: organizationId,
          originalname: safeName,
        },
      );
      uploadedKeys.push(uploaded.key);

      created = await this.prisma.document.create({
        data: {
          organizationId,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          category: dto.category,
          fileName: safeName,
          mimeType: file.mimetype,
          sizeBytes: mainBuffer.length,
          objectKey: uploaded.key,
          thumbnailObjectKey,
          sha256: uploaded.sha256,
          uploadedByUserId: user.id,
          isPublicToMembers: dto.isPublicToMembers ?? true,
        },
        include: {
          uploadedBy: {
            select: {
              firstName: true,
              lastName: true,
            },
          },
        },
      });
    } catch (error) {
      if (uploadedKeys.length > 0) {
        await Promise.allSettled(uploadedKeys.map((key) => this.storageService.deleteObject(key)));
      }
      throw error;
    }

    await this.auditService.record({
      organizationId,
      actorUserId: user.id,
      action: 'DOCUMENT_UPLOADED',
      entityType: 'Document',
      entityId: created.id,
      metadata: {
        title: created.title,
        category: created.category,
        mimeType: created.mimeType,
        hasThumbnail: Boolean(created.thumbnailObjectKey),
      },
      ipAddress,
    });

    return {
      id: created.id,
      organizationId: created.organizationId,
      title: created.title,
      description: created.description,
      category: created.category,
      fileName: created.fileName,
      mimeType: created.mimeType,
      sizeBytes: created.sizeBytes,
      sha256: created.sha256,
      hasThumbnail: Boolean(created.thumbnailObjectKey),
      isPublicToMembers: created.isPublicToMembers,
      createdAt: created.createdAt.toISOString(),
      uploadedByName: `${created.uploadedBy.firstName} ${created.uploadedBy.lastName}`,
    };
  }

  async getPresignedUrls(
    organizationId: string,
    documentId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<DocumentPresignedResponse> {
    const doc = await this.findAccessibleDocument(organizationId, documentId, user, membership);

    const [downloadUrl, thumbnailUrl] = await Promise.all([
      this.storageService.getPresignedDownloadUrl(doc.objectKey, PRESIGNED_TTL_SECONDS),
      doc.thumbnailObjectKey
        ? this.storageService.getPresignedDownloadUrl(doc.thumbnailObjectKey, PRESIGNED_TTL_SECONDS)
        : Promise.resolve(null),
    ]);

    return {
      documentId: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sha256: doc.sha256,
      downloadUrl,
      thumbnailUrl,
      expiresInSeconds: PRESIGNED_TTL_SECONDS,
    };
  }

  async downloadDocument(
    organizationId: string,
    documentId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string; sha256: string }> {
    const doc = await this.findAccessibleDocument(organizationId, documentId, user, membership);
    const buffer = await this.storageService.getObjectBuffer(doc.objectKey);

    return {
      buffer,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      sha256: doc.sha256,
    };
  }

  async deleteDocument(
    organizationId: string,
    documentId: string,
    userId: string,
    ipAddress?: string,
  ): Promise<{ deleted: true }> {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
    });

    if (!doc) {
      throw new NotFoundException('Documento no encontrado en esta organización');
    }

    await this.prisma.document.delete({
      where: { id: doc.id },
    });

    const keysToDelete = [
      doc.objectKey,
      ...(doc.thumbnailObjectKey ? [doc.thumbnailObjectKey] : []),
    ];
    const deleteResults = await Promise.allSettled(
      keysToDelete.map((key) => this.storageService.deleteObject(key)),
    );
    deleteResults.forEach((result, idx) => {
      if (result.status === 'rejected') {
        this.logger.warn(
          `Failed to delete S3 object ${keysToDelete[idx]} for document ${doc.id}: ${result.reason}`,
        );
      }
    });

    await this.auditService.record({
      organizationId,
      actorUserId: userId,
      action: 'DOCUMENT_DELETED',
      entityType: 'Document',
      entityId: doc.id,
      metadata: { title: doc.title, fileName: doc.fileName },
      ipAddress,
    });

    return { deleted: true };
  }

  private async findAccessibleDocument(
    organizationId: string,
    documentId: string,
    user: AuthenticatedUser,
    membership: Membership | null,
  ) {
    const doc = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
    });

    if (!doc) {
      throw new NotFoundException('Documento no encontrado en esta organización');
    }

    const canViewPrivate =
      user.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'VOCALIA';
    if (!doc.isPublicToMembers && !canViewPrivate) {
      throw new NotFoundException('Documento no disponible');
    }

    return doc;
  }

  private validateFileSignature(mimeType: string, buffer: Buffer): void {
    let valid = false;

    switch (mimeType) {
      case 'application/pdf':
        valid = buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
        break;
      case 'image/png':
        valid =
          buffer.length >= 8 &&
          buffer[0] === 0x89 &&
          buffer[1] === 0x50 &&
          buffer[2] === 0x4e &&
          buffer[3] === 0x47 &&
          buffer[4] === 0x0d &&
          buffer[5] === 0x0a &&
          buffer[6] === 0x1a &&
          buffer[7] === 0x0a;
        break;
      case 'image/jpeg':
        valid =
          buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
        break;
      case 'image/webp':
        valid =
          buffer.length >= 12 &&
          buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
          buffer.subarray(8, 12).toString('ascii') === 'WEBP';
        break;
      case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
        valid =
          buffer.length >= 4 &&
          buffer[0] === 0x50 &&
          buffer[1] === 0x4b &&
          (buffer[2] === 0x03 || buffer[2] === 0x05) &&
          (buffer[3] === 0x04 || buffer[3] === 0x06);
        break;
      case 'text/plain':
        valid = !buffer.subarray(0, Math.min(buffer.length, 1024)).includes(0x00);
        break;
      default:
        valid = false;
    }

    if (!valid) {
      throw new BadRequestException(
        'El contenido del archivo no coincide con el formato declarado',
      );
    }
  }

  private sanitizeFileName(rawName: string): string {
    const base = path.basename(rawName || 'archivo');
    const clean = base.replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean.length > 0 ? clean.slice(0, 120) : 'archivo';
  }
}
