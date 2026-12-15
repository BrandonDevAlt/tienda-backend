import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { SetUserMetadataHandler } from './commands/user-metadata.handlers.js';
import { GetUserMetadataHandler } from './queries/user-metadata.query-handlers.js';
import { UserMetadataController } from './user-metadata.controller.js';
import { UserMetadataPolicy } from './user-metadata.policy.js';
import { UserMetadataRepository } from './user-metadata.repository.js';

@Module({
  imports: [CqrsModule],
  controllers: [UserMetadataController],
  providers: [
    UserMetadataPolicy,
    UserMetadataRepository,
    SetUserMetadataHandler,
    GetUserMetadataHandler,
  ],
})
export class UserMetadataModule {}
