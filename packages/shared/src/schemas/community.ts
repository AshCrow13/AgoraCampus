import { z } from 'zod';

import { orgRoleSchema } from '../enums/roles.js';

export const ACTIVITY_STATUSES = ['DRAFT', 'PUBLISHED', 'CANCELLED', 'COMPLETED'] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];
export const activityStatusSchema = z.enum(ACTIVITY_STATUSES);

export const createActivitySchema = z.object({
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(160),
  description: z.string().trim().max(1500).optional(),
  location: z.string().trim().max(160).optional(),
  category: z.string().trim().min(2).max(40).default('GENERAL'),
  startsAt: z.string().datetime('Fecha de inicio inválida'),
  endsAt: z.string().datetime('Fecha de término inválida'),
  capacity: z.coerce.number().int().positive().max(5000).nullable().optional(),
});
export type CreateActivityInput = z.infer<typeof createActivitySchema>;

export const updateActivitySchema = createActivitySchema.partial().extend({
  status: activityStatusSchema.optional(),
});
export type UpdateActivityInput = z.infer<typeof updateActivitySchema>;

export const activityItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  category: z.string(),
  status: activityStatusSchema,
  startsAt: z.string(),
  endsAt: z.string(),
  capacity: z.number().int().nullable(),
  registrationsCount: z.number().int().nonnegative(),
  remainingSpots: z.number().int().nonnegative().nullable(),
  isRegistered: z.boolean(),
});
export type ActivityItem = z.infer<typeof activityItemSchema>;

export const DOCUMENT_CATEGORIES = [
  'ACTA',
  'ESTATUTO',
  'PRESUPUESTO',
  'COMUNICADO',
  'AFICHE',
  'OTRO',
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];
export const documentCategorySchema = z.enum(DOCUMENT_CATEGORIES);

export const documentItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  category: documentCategorySchema,
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  sha256: z.string(),
  hasThumbnail: z.boolean(),
  isPublicToMembers: z.boolean(),
  createdAt: z.string(),
  uploadedByName: z.string(),
});
export type DocumentItem = z.infer<typeof documentItemSchema>;

export const documentPresignedResponseSchema = z.object({
  documentId: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  sha256: z.string(),
  downloadUrl: z.string().url(),
  thumbnailUrl: z.string().url().nullable(),
  expiresInSeconds: z.number().int().positive(),
});
export type DocumentPresignedResponse = z.infer<typeof documentPresignedResponseSchema>;

export const FEEDBACK_STATUSES = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'ARCHIVED'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];
export const feedbackStatusSchema = z.enum(FEEDBACK_STATUSES);

export const FEEDBACK_CATEGORIES = [
  'SUGERENCIA',
  'RECLAMO',
  'BIENESTAR',
  'ACADEMICO',
  'OTRO',
] as const;
export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export const feedbackCategorySchema = z.enum(FEEDBACK_CATEGORIES);

export const createFeedbackSchema = z.object({
  category: feedbackCategorySchema.default('SUGERENCIA'),
  subject: z.string().trim().min(3, 'Mínimo 3 caracteres').max(140),
  message: z.string().trim().min(10, 'Describe tu mensaje (mínimo 10 caracteres)').max(3000),
  isAnonymous: z.boolean().default(true),
});
export type CreateFeedbackInput = z.infer<typeof createFeedbackSchema>;

export const respondFeedbackSchema = z.object({
  status: feedbackStatusSchema,
  adminResponse: z.string().trim().min(2, 'Ingresa una respuesta').max(2000),
});
export type RespondFeedbackInput = z.infer<typeof respondFeedbackSchema>;

export const feedbackItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  category: feedbackCategorySchema,
  subject: z.string(),
  message: z.string(),
  isAnonymous: z.boolean(),
  author: z
    .object({
      fullName: z.string(),
      email: z.string().email(),
    })
    .nullable(),
  trackingCode: z.string(),
  status: feedbackStatusSchema,
  adminResponse: z.string().nullable(),
  respondedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type FeedbackItem = z.infer<typeof feedbackItemSchema>;

export const feedbackTrackResponseSchema = z.object({
  found: z.boolean(),
  trackingCode: z.string(),
  category: feedbackCategorySchema.nullable(),
  subject: z.string().nullable(),
  status: feedbackStatusSchema.nullable(),
  adminResponse: z.string().nullable(),
  respondedAt: z.string().nullable(),
  createdAt: z.string().nullable(),
});
export type FeedbackTrackResponse = z.infer<typeof feedbackTrackResponseSchema>;

export const auditLogItemSchema = z.object({
  id: z.string(),
  organizationId: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
  createdAt: z.string(),
  actor: z
    .object({
      id: z.string(),
      fullName: z.string(),
      email: z.string(),
    })
    .nullable(),
});
export type AuditLogItem = z.infer<typeof auditLogItemSchema>;

export const MAIL_BROADCAST_STATUSES = ['QUEUED', 'PROCESSING', 'COMPLETED', 'FAILED'] as const;
export type MailBroadcastStatus = (typeof MAIL_BROADCAST_STATUSES)[number];
export const mailBroadcastStatusSchema = z.enum(MAIL_BROADCAST_STATUSES);

export const createMailBroadcastSchema = z.object({
  subject: z.string().trim().min(3, 'Mínimo 3 caracteres').max(160),
  bodyText: z.string().trim().min(10, 'Mínimo 10 caracteres').max(8000),
  targetRole: orgRoleSchema.nullable().optional(),
});
export type CreateMailBroadcastInput = z.infer<typeof createMailBroadcastSchema>;

export const mailBroadcastItemSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  subject: z.string(),
  bodyText: z.string(),
  targetRole: orgRoleSchema.nullable(),
  status: mailBroadcastStatusSchema,
  totalRecipients: z.number().int().nonnegative(),
  sentCount: z.number().int().nonnegative(),
  failedCount: z.number().int().nonnegative(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  createdByName: z.string(),
});
export type MailBroadcastItem = z.infer<typeof mailBroadcastItemSchema>;
