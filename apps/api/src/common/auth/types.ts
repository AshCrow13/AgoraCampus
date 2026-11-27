import type { OrgRole } from '@agora/shared';
import type { Membership, Organization } from '@prisma/client';
import type { Request } from 'express';

export interface JwtPayload {
  sub: string;
  email: string;
  isSuperAdmin: boolean;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isSuperAdmin: boolean;
}

export interface TenantContext {
  organizationId: string;
  organization: Organization;
  membership: Membership | null;
  effectiveRole: OrgRole | 'SUPER_ADMIN';
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  tenant?: TenantContext;
}
