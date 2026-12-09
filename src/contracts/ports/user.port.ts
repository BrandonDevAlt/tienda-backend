export type TenantRole =
  | 'owner'
  | 'admin'
  | 'sales'
  | 'production'
  | 'delivery';

export interface TenantMembership {
  tenantId: string;
  tenantName: string;
  roles: TenantRole[];
  isOwner: boolean;
  defaultBranchId: string | null;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  emailVerified: boolean;
  isSuperadmin: boolean;
  memberships: TenantMembership[];
  activeTenantId?: string;
  activeBranchId?: string;
  roles: TenantRole[];
}

export interface UserCredentials {
  id: string;
  email: string;
  passwordHash: string;
  emailVerified: boolean;
}

export interface UserPort {
  findCredentialsByEmail(email: string): Promise<UserCredentials | undefined>;
  /**
   * Loads the user with memberships. The active tenant comes from the session
   * context (cookie sessions) or from `claimedTenantId` (bearer tokens); it
   * is always validated against the user's memberships.
   */
  findAuthenticationUser(
    userId: string,
    sessionId?: string,
    claimedTenantId?: string,
  ): Promise<AuthenticatedUser | undefined>;
  markEmailVerified(userId: string, email: string): Promise<boolean>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
}

export const USER_PORT = Symbol('USER_PORT');
