import type { TenantRole } from '../../../shared/contracts/ports/user.port.js';

export class SetMemberRolesCommand {
  constructor(
    readonly tenantId: string,
    readonly membershipId: string,
    readonly roles: TenantRole[],
  ) {}
}

export class AddMemberCommand {
  constructor(
    readonly tenantId: string,
    readonly email: string,
    readonly roles: TenantRole[],
  ) {}
}

export class RemoveMemberCommand {
  constructor(
    readonly tenantId: string,
    readonly actorUserId: string,
    readonly membershipId: string,
  ) {}
}

export class ResetMemberPasswordCommand {
  constructor(
    readonly tenantId: string,
    readonly actorUserId: string,
    readonly membershipId: string,
  ) {}
}
