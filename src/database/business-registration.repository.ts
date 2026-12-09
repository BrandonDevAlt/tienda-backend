import { randomUUID } from 'node:crypto';
import { InjectDrizzle } from '@nestjs/drizzle';
import type { BusinessRegistrationPort } from '../contracts/ports/business-registration.port.js';
import {
  RegistrationEmailAlreadyExistsError,
  BUSINESS_REGISTRATION_PORT,
} from '../contracts/ports/business-registration.port.js';
import type { Database } from './database.js';
import {
  branches,
  membershipRoles,
  memberships,
  tenants,
  users,
} from './schema/index.js';

function isEmailUniqueViolation(error: unknown): boolean {
  let cause: unknown = error;
  while (cause && typeof cause === 'object') {
    if (
      'code' in cause &&
      cause.code === '23505' &&
      'constraint' in cause &&
      cause.constraint === 'users_email_unique'
    ) {
      return true;
    }

    cause = 'cause' in cause ? cause.cause : undefined;
  }

  return false;
}

function createTenantSlug(name: string): string {
  const slug =
    name
      .normalize('NFKD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'business';

  return `${slug}-${randomUUID().slice(0, 8)}`;
}

export class BusinessRegistrationRepository implements BusinessRegistrationPort {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async register(input: Parameters<BusinessRegistrationPort['register']>[0]) {
    try {
      return await this.database.transaction(async (transaction) => {
        const [user] = await transaction
          .insert(users)
          .values({
            email: input.email.trim().toLowerCase(),
            passwordHash: input.passwordHash,
            emailVerified: input.emailVerified ?? false,
          })
          .returning({ id: users.id });

        if (!user) {
          throw new Error('User registration did not return a user');
        }

        const [tenant] = await transaction
          .insert(tenants)
          .values({
            name: input.businessName.trim(),
            slug: createTenantSlug(input.businessName),
          })
          .returning({ id: tenants.id });

        if (!tenant) {
          throw new Error('Business registration did not return a tenant');
        }

        const [branch] = await transaction
          .insert(branches)
          .values({
            tenantId: tenant.id,
            name: input.branchName.trim(),
            code: 'main',
            address: input.branchAddress?.trim() || null,
          })
          .returning({ id: branches.id });

        if (!branch) {
          throw new Error('Business registration did not return a branch');
        }

        const [membership] = await transaction
          .insert(memberships)
          .values({
            userId: user.id,
            tenantId: tenant.id,
            defaultBranchId: branch.id,
            isOwner: true,
          })
          .returning({ id: memberships.id });

        if (!membership) {
          throw new Error('Business registration did not return a membership');
        }

        await transaction.insert(membershipRoles).values({
          tenantId: tenant.id,
          membershipId: membership.id,
          role: 'owner',
        });

        return {
          userId: user.id,
          tenantId: tenant.id,
          branchId: branch.id,
        };
      });
    } catch (error) {
      if (isEmailUniqueViolation(error)) {
        throw new RegistrationEmailAlreadyExistsError();
      }

      throw error;
    }
  }
}

export const businessRegistrationRepositoryProvider = {
  provide: BUSINESS_REGISTRATION_PORT,
  useClass: BusinessRegistrationRepository,
};
