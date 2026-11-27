import { z } from 'zod';

export const ASSEMBLY_STATUSES = ['SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED'] as const;
export type AssemblyStatus = (typeof ASSEMBLY_STATUSES)[number];
export const assemblyStatusSchema = z.enum(ASSEMBLY_STATUSES);

export const createAssemblySchema = z.object({
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(160),
  description: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(160).optional(),
  scheduledAt: z.string().datetime('Fecha programada inválida'),
  quorumPercentage: z.coerce.number().int().min(1).max(100).default(30),
  qrRotationSeconds: z.coerce.number().int().min(10).max(120).default(30),
});
export type CreateAssemblyInput = z.infer<typeof createAssemblySchema>;

export const assemblyCheckInSchema = z.object({
  token: z.string().trim().min(10, 'Token QR inválido'),
});
export type AssemblyCheckInInput = z.infer<typeof assemblyCheckInSchema>;

export const quorumLatestCheckInSchema = z.object({
  fullName: z.string(),
  careerCode: z.string().nullable(),
  checkedInAt: z.string(),
});
export type QuorumLatestCheckIn = z.infer<typeof quorumLatestCheckInSchema>;

export const quorumSnapshotSchema = z.object({
  assemblyId: z.string(),
  organizationId: z.string(),
  status: assemblyStatusSchema,
  attendeesCount: z.number().int().nonnegative(),
  eligibleVoters: z.number().int().nonnegative(),
  quorumRequiredCount: z.number().int().nonnegative(),
  quorumPercentage: z.number().int().min(1).max(100),
  attendancePercentage: z.number().nonnegative(),
  quorumReached: z.boolean(),
  latestCheckIn: quorumLatestCheckInSchema.nullable().optional(),
});
export type QuorumSnapshot = z.infer<typeof quorumSnapshotSchema>;

export const assemblyAttendeeSchema = z.object({
  id: z.string(),
  membershipId: z.string(),
  fullName: z.string(),
  email: z.string().email(),
  studentIdentifier: z.string().nullable(),
  careerCode: z.string().nullable(),
  checkedInAt: z.string(),
  method: z.string(),
});
export type AssemblyAttendee = z.infer<typeof assemblyAttendeeSchema>;

export const assemblySummarySchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  location: z.string().nullable(),
  status: assemblyStatusSchema,
  scheduledAt: z.string(),
  openedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  quorumPercentage: z.number().int().min(1).max(100),
  qrRotationSeconds: z.number().int().min(10).max(120),
  hasCheckedIn: z.boolean(),
  myCheckedInAt: z.string().nullable(),
  quorum: quorumSnapshotSchema,
});
export type AssemblySummary = z.infer<typeof assemblySummarySchema>;

export const assemblyDetailSchema = assemblySummarySchema.extend({
  attendees: z.array(assemblyAttendeeSchema).nullable(),
});
export type AssemblyDetail = z.infer<typeof assemblyDetailSchema>;

export const assemblyQrTokenSchema = z.object({
  assemblyId: z.string(),
  token: z.string(),
  slot: z.number().int().nonnegative(),
  issuedAt: z.string(),
  expiresAt: z.string(),
  rotationSeconds: z.number().int().positive(),
});
export type AssemblyQrToken = z.infer<typeof assemblyQrTokenSchema>;

export const assemblyCheckInResponseSchema = z.object({
  assemblyId: z.string(),
  checkedInAt: z.string(),
  quorum: quorumSnapshotSchema,
});
export type AssemblyCheckInResponse = z.infer<typeof assemblyCheckInResponseSchema>;
