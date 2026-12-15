import type { TenantRole } from './user.port.js';

export interface ProvisionMemberInput {
  tenantId: string;
  email: string;
  /** Used only when the email has no account yet. */
  passwordHash: string;
  roles: TenantRole[];
}

export interface ProvisionedMember {
  membershipId: string;
  userId: string;
  /** `true` when a new account was created (the caller owns a temporary password). */
  createdUser: boolean;
}

/**
 * Adds a person to a business. If the email already has an account only the
 * membership is created, so nobody's password is ever overwritten.
 */
export interface MemberProvisioningPort {
  provision(input: ProvisionMemberInput): Promise<ProvisionedMember>;
}

export class MemberAlreadyInTenantError extends Error {
  constructor() {
    super('The user already belongs to this business');
    this.name = 'MemberAlreadyInTenantError';
  }
}

export const MEMBER_PROVISIONING_PORT = Symbol('MEMBER_PROVISIONING_PORT');
