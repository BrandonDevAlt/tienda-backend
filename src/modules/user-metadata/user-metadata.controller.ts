import { Body, Controller, Get, Patch } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import type { AuthenticatedUser } from '../../shared/contracts/ports/user.port.js';
import { API_TAGS } from '../../shared/docs/api-tags.js';
import { SetUserMetadataCommand } from './commands/user-metadata.commands.js';
import { GetUserMetadataQuery } from './queries/user-metadata.queries.js';
import { UserMetadataPolicy } from './user-metadata.policy.js';
import { setMetadataSchema } from './user-metadata.schemas.js';

@ApiTags(API_TAGS.profile)
@Controller('me/metadata')
export class UserMetadataController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  @Can(UserMetadataPolicy, 'own')
  @ApiOperation({ summary: 'Devuelve la metadata del usuario autenticado' })
  get(@CurrentUser() user: AuthenticatedUser) {
    return this.queries.execute(new GetUserMetadataQuery(user.id));
  }

  @Patch()
  @Can(UserMetadataPolicy, 'own')
  @ApiOperation({
    summary:
      'Guarda una clave de la metadata del usuario (reemplaza el valor de esa clave)',
  })
  set(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: setMetadataSchema })
    input: z.infer<typeof setMetadataSchema>,
  ) {
    return this.commands.execute(new SetUserMetadataCommand(user.id, input));
  }
}
