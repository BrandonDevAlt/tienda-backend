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
  findAuthenticationUser(
    userId: string,
    sessionId?: string,
  ): Promise<AuthenticatedUser | undefined>;
  markEmailVerified(userId: string, email: string): Promise<boolean>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
}

export const USER_PORT = Symbol('USER_PORT');
