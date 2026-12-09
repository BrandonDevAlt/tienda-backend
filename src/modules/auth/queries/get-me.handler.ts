import { Inject, NotFoundException } from '@nestjs/common';
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import {
  USER_PORT,
  type UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import { GetMeQuery } from './get-me.query.js';

@QueryHandler(GetMeQuery)
export class GetMeHandler implements IQueryHandler<GetMeQuery> {
  constructor(@Inject(USER_PORT) private readonly users: UserPort) {}

  async execute(query: GetMeQuery) {
    const user = await this.users.findAuthenticationUser(
      query.userId,
      query.sessionId,
    );
    if (!user) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return user;
  }
}
