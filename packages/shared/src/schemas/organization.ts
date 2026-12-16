import { z } from 'zod';

import { identifierTypeSchema, orgRoleSchema } from '../enums/roles.js';

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Debe ser un color hexadecimal válido (#RRGGBB)');

export const httpUrlSchema = z
  .string()
  .url()
  .refine((val) => /^https?:\/\//i.test(val), 'La URL debe usar protocolo http o https');

export const organizationBrandingSchema = z.object({
  primaryColor: hexColorSchema,
  secondaryColor: hexColorSchema,
  logoUrl: httpUrlSchema.nullable().optional(),
});
export type OrganizationBranding = z.infer<typeof organizationBrandingSchema>;

export const careerSummarySchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  code: z.string(),
  name: z.string(),
  isActive: z.boolean(),
});
export type CareerSummary = z.infer<typeof careerSummarySchema>;

export const organizationSummarySchema = z.object({
  id: z.string(),
  slug: z.string().min(2),
  name: z.string().min(2),
  shortName: z.string().nullable().optional(),
  allowedDomains: z.array(z.string()),
  identifierType: identifierTypeSchema,
  identifierLabel: z.string().min(1),
  branding: organizationBrandingSchema,
});
export type OrganizationSummary = z.infer<typeof organizationSummarySchema>;

export const organizationDetailSchema = organizationSummarySchema.extend({
  isActive: z.boolean(),
  careers: z.array(careerSummarySchema),
  counts: z
    .object({
      memberships: z.number().int().nonnegative(),
      careers: z.number().int().nonnegative(),
    })
    .optional(),
});
export type OrganizationDetail = z.infer<typeof organizationDetailSchema>;

export const createOrganizationSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, 'Mínimo 2 caracteres')
    .max(48)
    .regex(/^[a-z0-9-]+$/, 'Solo minúsculas, números y guiones'),
  name: z.string().trim().min(3, 'Mínimo 3 caracteres').max(140),
  shortName: z.string().trim().min(2).max(40).optional(),
  allowedDomains: z.array(z.string().trim().min(3)).default([]),
  identifierType: identifierTypeSchema.default('RUT'),
  identifierLabel: z.string().trim().min(1).max(32).default('RUT'),
  primaryColor: hexColorSchema.default('#1e3a8a'),
  secondaryColor: hexColorSchema.default('#0f766e'),
  logoUrl: httpUrlSchema.nullable().optional(),
});
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const updateOrganizationSchema = createOrganizationSchema
  .omit({ slug: true })
  .partial()
  .extend({
    isActive: z.boolean().optional(),
  });
export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const createCareerSchema = z.object({
  code: z.string().trim().min(2, 'Mínimo 2 caracteres').max(16),
  name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(120),
});
export type CreateCareerInput = z.infer<typeof createCareerSchema>;

export const updateCareerSchema = z.object({
  code: z.string().trim().min(2).max(16).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  isActive: z.boolean().optional(),
});
export type UpdateCareerInput = z.infer<typeof updateCareerSchema>;

export const memberItemSchema = z.object({
  id: z.string(),
  userId: z.string(),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  role: orgRoleSchema,
  studentIdentifier: z.string().nullable(),
  isActive: z.boolean(),
  joinedAt: z.string(),
  career: z
    .object({
      id: z.string(),
      code: z.string(),
      name: z.string(),
    })
    .nullable(),
});
export type MemberItem = z.infer<typeof memberItemSchema>;

export const updateMembershipSchema = z.object({
  role: orgRoleSchema.optional(),
  careerId: z.string().nullable().optional(),
  studentIdentifier: z.string().trim().min(3).max(40).nullable().optional(),
  isActive: z.boolean().optional(),
});
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
