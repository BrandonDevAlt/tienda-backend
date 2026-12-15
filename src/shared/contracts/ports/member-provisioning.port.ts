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
  /** Removes the membership (and its roles) and closes that person's sessions in the business. */
  remove(input: MemberTarget): Promise<MemberRemoveResult>;
  /**
   * Replaces the password of a person who only belongs to this business and
   * closes all their sessions. Accounts shared with other businesses are never touched.
   */
  resetPassword(
    input: MemberTarget & { passwordHash: string },
  ): Promise<MemberResetResult>;
}

export interface MemberTarget {
  tenantId: string;
  membershipId: string;
  /** The admin acting; they cannot remove or reset themselves. */
  actorUserId: string;
}

export type MemberRemoveResult = 'removed' | 'not_found' | 'owner' | 'self';
export type MemberResetResult =
  'reset' | 'not_found' | 'owner' | 'self' | 'shared_account';

export class MemberAlreadyInTenantError extends Error {
  constructor() {
    super('The user already belongs to this business');
    this.name = 'MemberAlreadyInTenantError';
  }
}

export const MEMBER_PROVISIONING_PORT = Symbol('MEMBER_PROVISIONING_PORT');
