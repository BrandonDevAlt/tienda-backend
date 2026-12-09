export class SwitchTenantCommand {
  constructor(
    readonly userId: string,
    readonly sessionId: string,
    readonly tenantId: string,
    readonly branchId?: string,
  ) {}
}
