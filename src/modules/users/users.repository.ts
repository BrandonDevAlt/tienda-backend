import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, sql } from 'drizzle-orm';
import {
  USER_PORT,
  type AuthenticatedUser,
  type TenantMembership,
  type UserPort,
} from '../../shared/contracts/ports/user.port.js';
import type { Database } from '../../shared/database/database.js';
import {
  memberships,
  membershipRoles,
  sessionContexts,
  tenants,
  users,
} from '../../shared/database/schema/index.js';

/**
 * The tenant asked for by the session or the token must be one of the user's
 * active memberships: a removed membership is rejected, never silently swapped
 * for another business. Without a requested tenant (for example a platform
 * superadmin) the first membership is the default.
 */
export function resolveActiveMembership<T extends { tenantId: string }>(
  memberships: readonly T[],
  requestedTenantId: string | undefined,
): T | undefined {
  return requestedTenantId === undefined
    ? memberships[0]
    : memberships.find(
        (membership) => membership.tenantId === requestedTenantId,
      );
}

export class UsersRepository implements UserPort {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async findCredentialsByEmail(email: string) {
    const [user] = await this.database
      .select({
        id: users.id,
        email: users.email,
        passwordHash: users.passwordHash,
        emailVerified: users.emailVerified,
      })
      .from(users)
      .where(sql`lower(${users.email}) = ${email.trim().toLowerCase()}`)
      .limit(1);

    return user;
  }

  async findAuthenticationUser(
    userId: string,
    sessionId?: string,
    claimedTenantId?: string,
  ): Promise<AuthenticatedUser | undefined> {
    const [user] = await this.database
      .select({
        id: users.id,
        email: users.email,
        emailVerified: users.emailVerified,
        isSuperadmin: users.isSuperadmin,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!user) {
      return undefined;
    }

    const rows = await this.database
      .select({
        membershipId: memberships.id,
        tenantId: tenants.id,
        tenantName: tenants.name,
        defaultBranchId: memberships.defaultBranchId,
        isOwner: memberships.isOwner,
        role: membershipRoles.role,
      })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .leftJoin(
        membershipRoles,
        and(
          eq(membershipRoles.tenantId, memberships.tenantId),
          eq(membershipRoles.membershipId, memberships.id),
        ),
      )
      .where(
        and(eq(memberships.userId, userId), eq(memberships.isActive, true)),
      )
      .orderBy(asc(memberships.createdAt), asc(memberships.tenantId));

    const membershipById = new Map<string, TenantMembership>();
    for (const row of rows) {
      let membership = membershipById.get(row.membershipId);
      if (!membership) {
        membership = {
          tenantId: row.tenantId,
          tenantName: row.tenantName,
          roles: row.isOwner ? ['owner'] : [],
          isOwner: row.isOwner,
          defaultBranchId: row.defaultBranchId,
        };
        membershipById.set(row.membershipId, membership);
      }

      if (row.role && !membership.roles.includes(row.role)) {
        membership.roles.push(row.role);
      }
    }

    const userMemberships = [...membershipById.values()];
    const [context] = sessionId
      ? await this.database
          .select({
            tenantId: sessionContexts.tenantId,
            branchId: sessionContexts.branchId,
          })
          .from(sessionContexts)
          .where(eq(sessionContexts.sessionId, sessionId))
          .limit(1)
      : [];
    const requestedTenantId = context?.tenantId ?? claimedTenantId;
    const activeMembership = resolveActiveMembership(
      userMemberships,
      requestedTenantId,
    );

    return {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      isSuperadmin: user.isSuperadmin,
      memberships: userMemberships,
      activeTenantId: activeMembership?.tenantId,
      activeBranchId:
        activeMembership &&
        activeMembership.tenantId === context?.tenantId &&
        context?.branchId
          ? context.branchId
          : (activeMembership?.defaultBranchId ?? undefined),
      roles: activeMembership?.roles ?? [],
    };
  }

  async markEmailVerified(userId: string, email: string): Promise<boolean> {
    const updated = await this.database
      .update(users)
      .set({ emailVerified: true, updatedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.email, email)))
      .returning({ id: users.id });

    return updated.length > 0;
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.database
      .update(users)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(users.id, userId));
  }
}

export const usersRepositoryProvider = {
  provide: USER_PORT,
  useClass: UsersRepository,
};
