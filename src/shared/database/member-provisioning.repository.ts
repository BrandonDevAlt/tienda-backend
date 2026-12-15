import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  MEMBER_PROVISIONING_PORT,
  MemberAlreadyInTenantError,
  type MemberProvisioningPort,
  type ProvisionMemberInput,
} from '../contracts/ports/member-provisioning.port.js';
import type { Database } from './database.js';
import {
  branches,
  membershipRoles,
  memberships,
  users,
} from './schema/index.js';

export class MemberProvisioningRepository implements MemberProvisioningPort {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async provision(input: ProvisionMemberInput) {
    const email = input.email.trim().toLowerCase();

    return this.database.transaction(async (transaction) => {
      const [existing] = await transaction
        .select({ id: users.id })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);

      let userId = existing?.id;
      const createdUser = userId === undefined;
      if (userId === undefined) {
        // The admin vouches for the address, so no verification mail is needed.
        const [user] = await transaction
          .insert(users)
          .values({
            email,
            passwordHash: input.passwordHash,
            emailVerified: true,
          })
          .returning({ id: users.id });
        if (!user) {
          throw new Error('Member provisioning did not return a user');
        }
        userId = user.id;
      }

      const [already] = await transaction
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.tenantId, input.tenantId),
            eq(memberships.userId, userId),
          ),
        )
        .limit(1);
      if (already) {
        throw new MemberAlreadyInTenantError();
      }

      const [branch] = await transaction
        .select({ id: branches.id })
        .from(branches)
        .where(
          and(
            eq(branches.tenantId, input.tenantId),
            eq(branches.isActive, true),
          ),
        )
        .orderBy(asc(branches.createdAt))
        .limit(1);

      const [membership] = await transaction
        .insert(memberships)
        .values({
          tenantId: input.tenantId,
          userId,
          defaultBranchId: branch?.id ?? null,
        })
        .returning({ id: memberships.id });
      if (!membership) {
        throw new Error('Member provisioning did not return a membership');
      }

      if (input.roles.length > 0) {
        await transaction.insert(membershipRoles).values(
          input.roles.map((role) => ({
            tenantId: input.tenantId,
            membershipId: membership.id,
            role,
          })),
        );
      }

      return { membershipId: membership.id, userId, createdUser };
    });
  }
}

export const memberProvisioningRepositoryProvider = {
  provide: MEMBER_PROVISIONING_PORT,
  useClass: MemberProvisioningRepository,
};
