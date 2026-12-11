import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import sharp from 'sharp';

import { AuditService } from '../audit/audit.service';
import type { AuthenticatedUser } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { DocumentsService } from './documents.service';

describe('DocumentsService', () => {
  let service: DocumentsService;
  let prismaMock: {
    document: { create: jest.Mock; findFirst: jest.Mock; delete: jest.Mock };
  };
  let storageMock: {
    uploadBuffer: jest.Mock;
    getPresignedDownloadUrl: jest.Mock;
    deleteObject: jest.Mock;
  };
  let auditMock: { record: jest.Mock };

  const adminUser: AuthenticatedUser = {
    id: 'user-1',
    email: 'presidencia@alumnos.uach.cl',
    firstName: 'Matías',
    lastName: 'Rojas',
    isSuperAdmin: false,
  };

  beforeEach(async () => {
    prismaMock = {
      document: { create: jest.fn(), findFirst: jest.fn(), delete: jest.fn() },
    };
    storageMock = {
      uploadBuffer: jest.fn(),
      getPresignedDownloadUrl: jest.fn(),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };
    auditMock = { record: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: PrismaService, useValue: prismaMock },
        { provide: StorageService, useValue: storageMock },
        { provide: AuditService, useValue: auditMock },
      ],
    }).compile();

    service = moduleRef.get(DocumentsService);
  });

  it('processes uploaded PNG image with Sharp, uploads WebP thumbnail and records audit', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 3,
        background: { r: 30, g: 58, b: 138 },
      },
    })
      .png()
      .toBuffer();

    storageMock.uploadBuffer
      .mockResolvedValueOnce({
        key: 'orgs/org-1/documents/uuid/thumb.webp',
        sha256: 'thumbsha',
      })
      .mockResolvedValueOnce({
        key: 'orgs/org-1/documents/uuid/afiche.png',
        sha256: 'mainsha',
      });

    prismaMock.document.create.mockResolvedValue({
      id: 'doc-1',
      organizationId: 'org-1',
      title: 'Afiche Semana',
      description: null,
      category: 'AFICHE',
      fileName: 'afiche.png',
      mimeType: 'image/png',
      sizeBytes: pngBuffer.length,
      objectKey: 'orgs/org-1/documents/uuid/afiche.png',
      thumbnailObjectKey: 'orgs/org-1/documents/uuid/thumb.webp',
      sha256: 'mainsha',
      isPublicToMembers: true,
      createdAt: new Date('2026-11-27T23:59:00.000Z'),
      uploadedBy: { firstName: 'Matías', lastName: 'Rojas' },
    });

    const doc = await service.uploadDocument(
      'org-1',
      adminUser,
      { title: 'Afiche Semana', category: 'AFICHE', isPublicToMembers: true },
      {
        originalname: 'afiche.png',
        mimetype: 'image/png',
        size: pngBuffer.length,
        buffer: pngBuffer,
      },
    );

    expect(doc.hasThumbnail).toBe(true);
    expect(storageMock.uploadBuffer).toHaveBeenCalledTimes(2);
    expect(storageMock.uploadBuffer).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/thumb\.webp$/),
      expect.any(Buffer),
      'image/webp',
      expect.objectContaining({ type: 'thumbnail' }),
    );
    expect(auditMock.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DOCUMENT_UPLOADED' }),
    );
  });

  it('rejects unsupported MIME types', async () => {
    await expect(
      service.uploadDocument(
        'org-1',
        adminUser,
        { title: 'Script', category: 'OTRO' },
        {
          originalname: 'payload.exe',
          mimetype: 'application/x-msdownload',
          size: 100,
          buffer: Buffer.from('MZ'),
        },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects spoofed PDF files failing magic-byte validation', async () => {
    const fakePdf = Buffer.from('not-a-real-pdf-content');
    await expect(
      service.uploadDocument(
        'org-1',
        adminUser,
        { title: 'Fake PDF', category: 'OTRO' },
        {
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          size: fakePdf.length,
          buffer: fakePdf,
        },
      ),
    ).rejects.toThrow(BadRequestException);
    expect(storageMock.uploadBuffer).not.toHaveBeenCalled();
  });

  it('rejects corrupt PNG images with BadRequestException before uploading to S3', async () => {
    const corruptPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
    await expect(
      service.uploadDocument(
        'org-1',
        adminUser,
        { title: 'Corrupt PNG', category: 'AFICHE' },
        {
          originalname: 'corrupt.png',
          mimetype: 'image/png',
          size: corruptPng.length,
          buffer: corruptPng,
        },
      ),
    ).rejects.toThrow(BadRequestException);
    expect(storageMock.uploadBuffer).not.toHaveBeenCalled();
  });

  it('cleans up uploaded S3 objects when Prisma document creation fails', async () => {
    const pngBuffer = await sharp({
      create: {
        width: 100,
        height: 100,
        channels: 3,
        background: { r: 10, g: 20, b: 30 },
      },
    })
      .png()
      .toBuffer();

    storageMock.uploadBuffer
      .mockResolvedValueOnce({
        key: 'orgs/org-1/documents/uuid/thumb.webp',
        sha256: 'thumbsha',
      })
      .mockResolvedValueOnce({
        key: 'orgs/org-1/documents/uuid/afiche.png',
        sha256: 'mainsha',
      });
    prismaMock.document.create.mockRejectedValue(new Error('DB write failed'));

    await expect(
      service.uploadDocument(
        'org-1',
        adminUser,
        { title: 'Afiche', category: 'AFICHE' },
        {
          originalname: 'afiche.png',
          mimetype: 'image/png',
          size: pngBuffer.length,
          buffer: pngBuffer,
        },
      ),
    ).rejects.toThrow('DB write failed');

    expect(storageMock.deleteObject).toHaveBeenCalledTimes(2);
    expect(storageMock.deleteObject).toHaveBeenCalledWith(
      expect.stringMatching(/^orgs\/org-1\/documents\/.+\/thumb\.webp$/),
    );
    expect(storageMock.deleteObject).toHaveBeenCalledWith('orgs/org-1/documents/uuid/afiche.png');
  });

  it('deletes database record before cleaning up S3 objects', async () => {
    const callOrder: string[] = [];
    prismaMock.document.findFirst.mockResolvedValue({
      id: 'doc-1',
      organizationId: 'org-1',
      title: 'Acta',
      fileName: 'acta.pdf',
      objectKey: 'orgs/org-1/documents/uuid/acta.pdf',
      thumbnailObjectKey: 'orgs/org-1/documents/uuid/thumb.webp',
    });
    prismaMock.document.delete.mockImplementation(async () => {
      callOrder.push('db.delete');
      return { id: 'doc-1' };
    });
    storageMock.deleteObject.mockImplementation(async (key: string) => {
      callOrder.push(`s3.delete:${key}`);
    });

    const result = await service.deleteDocument('org-1', 'doc-1', 'user-1');

    expect(result).toEqual({ deleted: true });
    expect(callOrder[0]).toBe('db.delete');
    expect(storageMock.deleteObject).toHaveBeenCalledWith('orgs/org-1/documents/uuid/acta.pdf');
    expect(storageMock.deleteObject).toHaveBeenCalledWith('orgs/org-1/documents/uuid/thumb.webp');
  });
});
