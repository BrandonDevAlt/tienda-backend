import type { SetMetadataInput } from '../user-metadata.schemas.js';

export class SetUserMetadataCommand {
  constructor(
    readonly userId: string,
    readonly input: SetMetadataInput,
  ) {}
}
