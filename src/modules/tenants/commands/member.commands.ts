import type { TenantRole } from '../../../shared/contracts/ports/user.port.js';

export class SetMemberRolesCommand {
  constructor(
    readonly tenantId: string,
    readonly membershipId: string,
    readonly roles: TenantRole[],
  ) {}
}
