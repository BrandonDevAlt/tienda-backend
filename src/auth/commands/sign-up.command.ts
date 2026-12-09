export interface SignUpInput {
  email: string;
  password: string;
  businessName: string;
  branchName: string;
  branchAddress?: string;
}

export class SignUpCommand {
  constructor(readonly input: SignUpInput) {}
}
