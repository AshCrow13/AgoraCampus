import { z } from 'zod';

import { identifierTypeSchema } from '../enums/roles.js';

export const organizationBrandingSchema = z.object({
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  logoUrl: z.string().url().nullable().optional(),
});
export type OrganizationBranding = z.infer<typeof organizationBrandingSchema>;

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
