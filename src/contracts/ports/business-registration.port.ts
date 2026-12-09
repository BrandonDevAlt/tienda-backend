export interface RegisterBusinessInput {
  email: string;
  passwordHash: string;
  businessName: string;
  branchName: string;
  branchAddress?: string;
  /** Accounts created by the platform superadmin skip email verification (ADR-0003 §7.10). */
  emailVerified?: boolean;
}

export interface RegisteredBusiness {
  userId: string;
  tenantId: string;
  branchId: string;
}

export interface BusinessRegistrationPort {
  register(input: RegisterBusinessInput): Promise<RegisteredBusiness>;
}

export class RegistrationEmailAlreadyExistsError extends Error {
  constructor() {
    super('A user with this email already exists');
    this.name = 'RegistrationEmailAlreadyExistsError';
  }
}

export const BUSINESS_REGISTRATION_PORT = Symbol('BUSINESS_REGISTRATION_PORT');
