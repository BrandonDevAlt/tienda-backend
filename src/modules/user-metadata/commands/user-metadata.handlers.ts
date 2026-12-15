import { NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { UserMetadataRepository } from '../user-metadata.repository.js';
import { SetUserMetadataCommand } from './user-metadata.commands.js';

@CommandHandler(SetUserMetadataCommand)
export class SetUserMetadataHandler implements ICommandHandler<SetUserMetadataCommand> {
  constructor(private readonly repository: UserMetadataRepository) {}

  async execute({ userId, input }: SetUserMetadataCommand) {
    const metadata = await this.repository.setKey(
      userId,
      input.key,
      input.value,
    );
    if (!metadata) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return metadata;
  }
}
