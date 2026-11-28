import { randomUUID } from 'node:crypto';
import path from 'node:path';

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  DocumentCategory,
  DocumentItem,
  DocumentPresignedResponse,
} from '@agora/shared';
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

    const docUuid = randomUUID();
    const safeName = this.sanitizeFileName(file.originalname);
    const objectKey = `orgs/${organizationId}/documents/${docUuid}/${safeName}`;

    let mainBuffer = file.buffer;
    let thumbnailObjectKey: string | null = null;

    if (IMAGE_MIME_TYPES.has(file.mimetype)) {
      mainBuffer = await sharp(file.buffer)
        .rotate()
        .resize({ width: 1920, withoutEnlargement: true })
        .toBuffer();

      const thumbBuffer = await sharp(file.buffer)
        .rotate()
        .resize({ width: 480, withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();

      thumbnailObjectKey = `orgs/${organizationId}/documents/${docUuid}/thumb.webp`;
      await this.storageService.uploadBuffer(thumbnailObjectKey, thumbBuffer, 'image/webp', {
        organizationid: organizationId,
        type: 'thumbnail',
      });
    }

    const uploaded = await this.storageService.uploadBuffer(objectKey, mainBuffer, file.mimetype, {
      organizationid: organizationId,
      originalname: safeName,
    });

    const created = await this.prisma.document.create({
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

    await Promise.all([
      this.storageService.deleteObject(doc.objectKey),
      doc.thumbnailObjectKey
        ? this.storageService.deleteObject(doc.thumbnailObjectKey)
        : Promise.resolve(),
    ]);

    await this.prisma.document.delete({
      where: { id: doc.id },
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

  private sanitizeFileName(rawName: string): string {
    const base = path.basename(rawName || 'archivo');
    const clean = base.replace(/[^a-zA-Z0-9._-]/g, '_');
    return clean.length > 0 ? clean.slice(0, 120) : 'archivo';
  }
}
