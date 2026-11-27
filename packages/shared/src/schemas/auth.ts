import { z } from 'zod';

import { orgRoleSchema } from '../enums/roles.js';
import { organizationBrandingSchema } from './organization.js';

export const loginSchema = z.object({
  email: z.string().trim().email('Ingresa un correo válido'),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  organizationSlug: z.string().trim().min(2, 'Selecciona un Centro de Estudiantes'),
  email: z.string().trim().email('Ingresa un correo institucional válido'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(128),
  firstName: z.string().trim().min(2, 'Mínimo 2 caracteres').max(60),
  lastName: z.string().trim().min(2, 'Mínimo 2 caracteres').max(60),
  careerId: z.string().optional(),
  studentIdentifier: z.string().trim().min(3, 'Mínimo 3 caracteres').max(40).optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const authMembershipSchema = z.object({
  membershipId: z.string(),
  organizationId: z.string(),
  organizationSlug: z.string(),
  organizationName: z.string(),
  organizationShortName: z.string().nullable(),
  role: orgRoleSchema,
  careerId: z.string().nullable(),
  careerName: z.string().nullable(),
  studentIdentifier: z.string().nullable(),
  branding: organizationBrandingSchema,
});
export type AuthMembership = z.infer<typeof authMembershipSchema>;

export const authUserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  isSuperAdmin: z.boolean(),
  memberships: z.array(authMembershipSchema),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const authResponseSchema = z.object({
  accessToken: z.string(),
  user: authUserSchema,
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

export const demoAccountSchema = z.object({
  label: z.string(),
  description: z.string(),
  email: z.string().email(),
  password: z.string(),
  roleLabel: z.string(),
  organizationSlug: z.string().nullable(),
  organizationName: z.string(),
  primaryColor: z.string(),
});
export type DemoAccount = z.infer<typeof demoAccountSchema>;

export const demoAccountsResponseSchema = z.object({
  enabled: z.boolean(),
  accounts: z.array(demoAccountSchema),
});
export type DemoAccountsResponse = z.infer<typeof demoAccountsResponseSchema>;
