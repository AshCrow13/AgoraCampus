import { z } from 'zod';

export const ORG_ROLES = ['ORG_ADMIN', 'VOCALIA', 'STUDENT'] as const;
export type OrgRole = (typeof ORG_ROLES)[number];
export const orgRoleSchema = z.enum(ORG_ROLES);

export const IDENTIFIER_TYPES = ['RUT', 'DNI', 'MATRICULA', 'CUSTOM'] as const;
export type IdentifierType = (typeof IDENTIFIER_TYPES)[number];
export const identifierTypeSchema = z.enum(IDENTIFIER_TYPES);
