import { z } from 'zod';

export const ELECTION_STATUSES = ['DRAFT', 'SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED'] as const;
export type ElectionStatus = (typeof ELECTION_STATUSES)[number];
export const electionStatusSchema = z.enum(ELECTION_STATUSES);

export const createElectionOptionSchema = z.object({
  label: z.string().trim().min(1, 'El nombre de la opción es obligatorio').max(120),
  description: z.string().trim().max(300).optional(),
});
export type CreateElectionOptionInput = z.infer<typeof createElectionOptionSchema>;

export const createElectionSchema = z.object({
  title: z.string().trim().min(3, 'Mínimo 3 caracteres').max(160),
  description: z.string().trim().max(1000).optional(),
  startsAt: z.string().datetime().optional(),
  endsAt: z.string().datetime('Ingresa una fecha de cierre válida'),
  options: z
    .array(createElectionOptionSchema)
    .min(2, 'Agrega al menos 2 opciones')
    .max(20, 'Máximo 20 opciones'),
});
export type CreateElectionInput = z.infer<typeof createElectionSchema>;

export const castVoteSchema = z.object({
  optionId: z.string().min(1, 'Selecciona una opción'),
});
export type CastVoteInput = z.infer<typeof castVoteSchema>;

export const electionOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string().nullable(),
  displayOrder: z.number().int().nonnegative(),
});
export type ElectionOption = z.infer<typeof electionOptionSchema>;

export const electionResultOptionSchema = z.object({
  optionId: z.string(),
  label: z.string(),
  votes: z.number().int().nonnegative(),
  percentage: z.number().nonnegative(),
});
export type ElectionResultOption = z.infer<typeof electionResultOptionSchema>;

export const electionTallySchema = z.object({
  totalReceipts: z.number().int().nonnegative(),
  totalBallots: z.number().int().nonnegative(),
  integrityVerified: z.boolean(),
  eligibleVoters: z.number().int().nonnegative(),
  turnoutPercentage: z.number().nonnegative(),
  options: z.array(electionResultOptionSchema),
});
export type ElectionTally = z.infer<typeof electionTallySchema>;

export const electionSummarySchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  status: electionStatusSchema,
  startsAt: z.string(),
  endsAt: z.string(),
  closedAt: z.string().nullable(),
  optionsCount: z.number().int().nonnegative(),
  totalReceipts: z.number().int().nonnegative(),
  hasVoted: z.boolean(),
  myReceiptCode: z.string().nullable(),
  hasMinutes: z.boolean(),
  tallySha256: z.string().nullable(),
});
export type ElectionSummary = z.infer<typeof electionSummarySchema>;

export const electionDetailSchema = electionSummarySchema.extend({
  options: z.array(electionOptionSchema),
  myReceipt: z
    .object({
      receiptCode: z.string(),
      castAt: z.string(),
    })
    .nullable(),
  results: electionTallySchema.nullable(),
  minutesGeneratedAt: z.string().nullable(),
});
export type ElectionDetail = z.infer<typeof electionDetailSchema>;

export const voteReceiptResponseSchema = z.object({
  electionId: z.string(),
  receiptCode: z.string(),
  castAt: z.string(),
});
export type VoteReceiptResponse = z.infer<typeof voteReceiptResponseSchema>;

export const verifyReceiptResponseSchema = z.object({
  verified: z.boolean(),
  electionId: z.string(),
  receiptCode: z.string(),
  castAt: z.string().nullable(),
});
export type VerifyReceiptResponse = z.infer<typeof verifyReceiptResponseSchema>;

export const electionMinutesResponseSchema = z.object({
  electionId: z.string(),
  tallySha256: z.string(),
  objectKey: z.string(),
  generatedAt: z.string(),
  downloadUrl: z.string(),
});
export type ElectionMinutesResponse = z.infer<typeof electionMinutesResponseSchema>;
