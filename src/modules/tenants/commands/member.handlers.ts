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
import {
  AddMemberCommand,
  RemoveMemberCommand,
  ResetMemberPasswordCommand,
  SetMemberRolesCommand,
} from './member.commands.js';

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

@CommandHandler(RemoveMemberCommand)
export class RemoveMemberHandler implements ICommandHandler<RemoveMemberCommand> {
  constructor(
    @Inject(MEMBER_PROVISIONING_PORT)
    private readonly provisioning: MemberProvisioningPort,
  ) {}

  async execute(command: RemoveMemberCommand): Promise<void> {
    const result = await this.provisioning.remove({
      tenantId: command.tenantId,
      membershipId: command.membershipId,
      actorUserId: command.actorUserId,
    });
    if (result === 'not_found') {
      throw new NotFoundException('Miembro no encontrado');
    }
    if (result === 'owner') {
      throw new UnprocessableEntityException(
        'El propietario no se puede quitar del negocio',
      );
    }
    if (result === 'self') {
      throw new UnprocessableEntityException(
        'No puedes quitarte a ti mismo del negocio',
      );
    }
  }
}

/** Issues a new temporary password, shown once, when someone lost theirs. */
@CommandHandler(ResetMemberPasswordCommand)
export class ResetMemberPasswordHandler implements ICommandHandler<ResetMemberPasswordCommand> {
  constructor(
    @Inject(MEMBER_PROVISIONING_PORT)
    private readonly provisioning: MemberProvisioningPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<PasswordHasher, 'hash'>,
  ) {}

  async execute(command: ResetMemberPasswordCommand) {
    const temporaryPassword = randomBytes(12).toString('base64url');
    const result = await this.provisioning.resetPassword({
      tenantId: command.tenantId,
      membershipId: command.membershipId,
      actorUserId: command.actorUserId,
      passwordHash: await this.passwordHasher.hash(temporaryPassword),
    });

    if (result === 'not_found') {
      throw new NotFoundException('Miembro no encontrado');
    }
    if (result === 'owner') {
      throw new UnprocessableEntityException(
        'La contraseña del propietario no se puede restablecer desde aquí',
      );
    }
    if (result === 'self') {
      throw new UnprocessableEntityException(
        'Para cambiar tu contraseña usa "Cambiar contraseña" en tu cuenta',
      );
    }
    if (result === 'shared_account') {
      throw new UnprocessableEntityException(
        'Esa cuenta también pertenece a otros negocios. La persona debe usar "Olvidé mi contraseña".',
      );
    }

    return { temporaryPassword };
  }
}
