import { Inject, NotFoundException } from '@nestjs/common';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { TenantSwitchedEvent } from '../../../shared/contracts/events/auth.events.js';
import {
  TENANT_CONTEXT_PORT,
  type TenantContextPort,
} from '../../../shared/contracts/ports/tenant-context.port.js';
import {
  USER_PORT,
  type UserPort,
} from '../../../shared/contracts/ports/user.port.js';
import { SwitchTenantCommand } from './switch-tenant.command.js';

@CommandHandler(SwitchTenantCommand)
export class SwitchTenantHandler implements ICommandHandler<SwitchTenantCommand> {
  constructor(
    @Inject(USER_PORT) private readonly users: UserPort,
    @Inject(TENANT_CONTEXT_PORT)
    private readonly tenantContext: TenantContextPort,
    @Inject(EventBus)
    private readonly events: Pick<EventBus, 'publish'>,
  ) {}

  async execute(command: SwitchTenantCommand) {
    const user = await this.users.findAuthenticationUser(
      command.userId,
      command.sessionId,
    );
    const membership = user?.memberships.find(
      (item) => item.tenantId === command.tenantId,
    );

    if (!user || !membership) {
      throw new NotFoundException('Negocio no encontrado');
    }

    const branchId = command.branchId ?? membership.defaultBranchId;
    const changed = await this.tenantContext.setActiveContext(
      command.sessionId,
      command.userId,
      command.tenantId,
      branchId,
    );

    if (!changed) {
      throw new NotFoundException('Negocio o sede no encontrado');
    }

    const updatedUser = await this.users.findAuthenticationUser(
      command.userId,
      command.sessionId,
    );
    if (!updatedUser) {
      throw new NotFoundException('Usuario no encontrado');
    }

    this.events.publish(
      new TenantSwitchedEvent(
        command.tenantId,
        command.userId,
        branchId ?? null,
      ),
    );

    return updatedUser;
  }
}
