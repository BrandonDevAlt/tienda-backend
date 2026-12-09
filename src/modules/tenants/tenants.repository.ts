import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, count, eq, inArray } from 'drizzle-orm';
import type { Database } from '../../shared/database/database.js';
import {
  branches,
  membershipRoles,
  memberships,
  users,
} from '../../shared/database/schema/index.js';
import type { TenantRole } from '../../shared/contracts/ports/user.port.js';

export interface BranchView {
  id: string;
  name: string;
  code: string;
  address: string | null;
  isActive: boolean;
}

export interface MemberView {
  membershipId: string;
  userId: string;
  email: string;
  isOwner: boolean;
  isActive: boolean;
  roles: TenantRole[];
}

const branchColumns = {
  id: branches.id,
  name: branches.name,
  code: branches.code,
  address: branches.address,
  isActive: branches.isActive,
};

/** Every query is scoped by `tenant_id`; a foreign id is indistinguishable from a missing one. */
export class TenantsRepository {
  constructor(@InjectDrizzle() private readonly database: Database) {}

  async listBranches(tenantId: string, page: number, pageSize: number) {
    const where = eq(branches.tenantId, tenantId);
    const [rows, [total]] = await Promise.all([
      this.database
        .select(branchColumns)
        .from(branches)
        .where(where)
        .orderBy(asc(branches.createdAt), asc(branches.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(branches).where(where),
    ]);

    return { rows, total: total?.value ?? 0 };
  }

  async branchCodeExists(tenantId: string, code: string): Promise<boolean> {
    const [row] = await this.database
      .select({ id: branches.id })
      .from(branches)
      .where(and(eq(branches.tenantId, tenantId), eq(branches.code, code)))
      .limit(1);

    return row !== undefined;
  }

  async createBranch(
    tenantId: string,
    input: { name: string; code: string; address?: string | undefined },
  ): Promise<BranchView> {
    const [row] = await this.database
      .insert(branches)
      .values({
        tenantId,
        name: input.name,
        code: input.code,
        address: input.address ?? null,
      })
      .returning(branchColumns);

    if (!row) {
      throw new Error('Branch insert did not return a row');
    }

    return row;
  }

  async updateBranch(
    tenantId: string,
    id: string,
    changes: { name?: string; address?: string | null },
  ): Promise<BranchView | undefined> {
    const [row] = await this.database
      .update(branches)
      .set({ ...changes, updatedAt: new Date() })
      .where(and(eq(branches.tenantId, tenantId), eq(branches.id, id)))
      .returning(branchColumns);

    return row;
  }

  /** Deactivates a branch unless it is the last active one (rows are locked to avoid a race). */
  async deactivateBranch(
    tenantId: string,
    id: string,
  ): Promise<'deactivated' | 'not_found' | 'last_active'> {
    return this.database.transaction(async (transaction) => {
      const tenantBranches = await transaction
        .select({ id: branches.id, isActive: branches.isActive })
        .from(branches)
        .where(eq(branches.tenantId, tenantId))
        .for('update');

      const target = tenantBranches.find((branch) => branch.id === id);
      if (!target) {
        return 'not_found';
      }
      if (!target.isActive) {
        return 'deactivated';
      }
      if (tenantBranches.filter((branch) => branch.isActive).length <= 1) {
        return 'last_active';
      }

      await transaction
        .update(branches)
        .set({ isActive: false, updatedAt: new Date() })
        .where(and(eq(branches.tenantId, tenantId), eq(branches.id, id)));

      return 'deactivated';
    });
  }

  async listMembers(tenantId: string, page: number, pageSize: number) {
    const where = eq(memberships.tenantId, tenantId);
    const [pageRows, [total]] = await Promise.all([
      this.database
        .select({
          membershipId: memberships.id,
          userId: users.id,
          email: users.email,
          isOwner: memberships.isOwner,
          isActive: memberships.isActive,
        })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(where)
        .orderBy(asc(memberships.createdAt), asc(memberships.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.database.select({ value: count() }).from(memberships).where(where),
    ]);

    const roleRows =
      pageRows.length === 0
        ? []
        : await this.database
            .select({
              membershipId: membershipRoles.membershipId,
              role: membershipRoles.role,
            })
            .from(membershipRoles)
            .where(
              and(
                eq(membershipRoles.tenantId, tenantId),
                inArray(
                  membershipRoles.membershipId,
                  pageRows.map((row) => row.membershipId),
                ),
              ),
            );

    const rows: MemberView[] = pageRows.map((row) => ({
      ...row,
      roles: roleRows
        .filter((role) => role.membershipId === row.membershipId)
        .map((role) => role.role),
    }));

    return { rows, total: total?.value ?? 0 };
  }

  /** Replaces the non-owner roles of a membership. Returns false when it is not in the tenant or is the owner. */
  async setMemberRoles(
    tenantId: string,
    membershipId: string,
    roles: TenantRole[],
  ): Promise<'updated' | 'not_found' | 'owner'> {
    return this.database.transaction(async (transaction) => {
      const [membership] = await transaction
        .select({ id: memberships.id, isOwner: memberships.isOwner })
        .from(memberships)
        .where(
          and(
            eq(memberships.tenantId, tenantId),
            eq(memberships.id, membershipId),
          ),
        )
        .for('update')
        .limit(1);

      if (!membership) {
        return 'not_found';
      }
      if (membership.isOwner) {
        return 'owner';
      }

      await transaction
        .delete(membershipRoles)
        .where(
          and(
            eq(membershipRoles.tenantId, tenantId),
            eq(membershipRoles.membershipId, membershipId),
          ),
        );
      if (roles.length > 0) {
        await transaction
          .insert(membershipRoles)
          .values(roles.map((role) => ({ tenantId, membershipId, role })));
      }

      return 'updated';
    });
  }
}
