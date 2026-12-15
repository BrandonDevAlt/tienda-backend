import { NotFoundException } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { UserMetadataRepository } from '../user-metadata.repository.js';
import { GetUserMetadataQuery } from './user-metadata.queries.js';

@QueryHandler(GetUserMetadataQuery)
export class GetUserMetadataHandler implements IQueryHandler<GetUserMetadataQuery> {
  constructor(private readonly repository: UserMetadataRepository) {}

  async execute({ userId }: GetUserMetadataQuery) {
    const metadata = await this.repository.get(userId);
    if (!metadata) {
      throw new NotFoundException('Usuario no encontrado');
    }

    return metadata;
  }
}
