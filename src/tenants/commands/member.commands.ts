import type { TenantRole } from '../../contracts/ports/user.port.js';

export class SetMemberRolesCommand {
  constructor(
    readonly tenantId: string,
    readonly membershipId: string,
    readonly roles: TenantRole[],
  ) {}
}
