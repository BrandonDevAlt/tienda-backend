export class CreateBranchCommand {
  constructor(
    readonly tenantId: string,
    readonly input: {
      name: string;
      code: string;
      address?: string | undefined;
    },
  ) {}
}

export class UpdateBranchCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
    readonly changes: { name?: string; address?: string | null },
  ) {}
}

export class DeactivateBranchCommand {
  constructor(
    readonly tenantId: string,
    readonly id: string,
  ) {}
}
