export class CreateTenantCommand {
  constructor(
    readonly input: {
      businessName: string;
      branchName: string;
      ownerEmail: string;
    },
  ) {}
}
