import { Module } from '@nestjs/common';
import { usersRepositoryProvider } from './users.repository.js';

@Module({
  providers: [usersRepositoryProvider],
  exports: [usersRepositoryProvider],
})
export class UsersModule {}
