import {
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { TenantsRepository } from '../tenants.repository.js';
import { SetMemberRolesCommand } from './member.commands.js';

@CommandHandler(SetMemberRolesCommand)
export class SetMemberRolesHandler implements ICommandHandler<SetMemberRolesCommand> {
  constructor(private readonly repository: TenantsRepository) {}

  async execute({
    tenantId,
    membershipId,
    roles,
  }: SetMemberRolesCommand): Promise<void> {
    const result = await this.repository.setMemberRoles(
      tenantId,
      membershipId,
      [...new Set(roles)],
    );

    if (result === 'not_found') {
      throw new NotFoundException('Miembro no encontrado');
    }
    if (result === 'owner') {
      throw new UnprocessableEntityException(
        'Los roles del propietario no se pueden modificar',
      );
    }
  }
}
