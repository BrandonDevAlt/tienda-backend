import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import {
  MEMBER_PROVISIONING_PORT,
  MemberAlreadyInTenantError,
  type MemberProvisioningPort,
  type MemberRemoveResult,
  type MemberResetResult,
  type MemberTarget,
  type ProvisionMemberInput,
} from '../contracts/ports/member-provisioning.port.js';
import type { Database } from './database.js';
import {
  branches,
  membershipRoles,
  memberships,
  sessionContexts,
  sessions,
  users,
} from './schema/index.js';

export class MemberProvisioningRepository implements MemberProvisioningPort {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  private async findTarget(
    transaction: Pick<Database, 'select'>,
    { tenantId, membershipId }: MemberTarget,
  ) {
    const [membership] = await transaction
      .select({
        userId: memberships.userId,
        isOwner: memberships.isOwner,
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.id, membershipId),
        ),
      )
      .for('update')
      .limit(1);

    return membership;
  }

  async remove(input: MemberTarget): Promise<MemberRemoveResult> {
    return this.database.transaction(async (transaction) => {
      const target = await this.findTarget(transaction, input);
      if (!target) return 'not_found';
      if (target.isOwner) return 'owner';
      if (target.userId === input.actorUserId) return 'self';

      // Roles go with the membership (FK cascade). Close the business context
      // of their open sessions so nothing keeps pointing at it.
      const userSessions = transaction
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.userId, target.userId));
      await transaction
        .delete(sessionContexts)
        .where(
          and(
            eq(sessionContexts.tenantId, input.tenantId),
            inArray(sessionContexts.sessionId, userSessions),
          ),
        );
      await transaction
        .delete(memberships)
        .where(
          and(
            eq(memberships.tenantId, input.tenantId),
            eq(memberships.id, input.membershipId),
          ),
        );

      return 'removed';
    });
  }

  async resetPassword(
    input: MemberTarget & { passwordHash: string },
  ): Promise<MemberResetResult> {
    return this.database.transaction(async (transaction) => {
      const target = await this.findTarget(transaction, input);
      if (!target) return 'not_found';
      if (target.isOwner) return 'owner';
      if (target.userId === input.actorUserId) return 'self';

      const [elsewhere] = await transaction
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.userId, target.userId),
            ne(memberships.tenantId, input.tenantId),
          ),
        )
        .limit(1);
      if (elsewhere) return 'shared_account';

      await transaction
        .update(users)
        .set({ passwordHash: input.passwordHash })
        .where(eq(users.id, target.userId));
      await transaction
        .delete(sessions)
        .where(eq(sessions.userId, target.userId));

      return 'reset';
    });
  }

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
