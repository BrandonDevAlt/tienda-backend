import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  Inject,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import {
  MEMBER_PROVISIONING_PORT,
  MemberAlreadyInTenantError,
  type MemberProvisioningPort,
} from '../../../shared/contracts/ports/member-provisioning.port.js';
import { TenantsRepository } from '../tenants.repository.js';
import { AddMemberCommand, SetMemberRolesCommand } from './member.commands.js';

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

/**
 * Adds a person without any email: a new account gets a random temporary
 * password that is returned once so the admin can hand it over in person.
 * An existing account just gains the membership and keeps its own password.
 */
@CommandHandler(AddMemberCommand)
export class AddMemberHandler implements ICommandHandler<AddMemberCommand> {
  constructor(
    @Inject(MEMBER_PROVISIONING_PORT)
    private readonly provisioning: MemberProvisioningPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<PasswordHasher, 'hash'>,
  ) {}

  async execute({ tenantId, email, roles }: AddMemberCommand) {
    const temporaryPassword = randomBytes(12).toString('base64url');
    const roleSet = [...new Set(roles)];

    try {
      const member = await this.provisioning.provision({
        tenantId,
        email,
        passwordHash: await this.passwordHasher.hash(temporaryPassword),
        roles: roleSet,
      });

      return {
        membershipId: member.membershipId,
        userId: member.userId,
        email,
        roles: roleSet,
        ...(member.createdUser ? { temporaryPassword } : {}),
      };
    } catch (error) {
      if (error instanceof MemberAlreadyInTenantError) {
        throw new ConflictException('Esa persona ya pertenece al negocio');
      }
      throw error;
    }
  }
}
