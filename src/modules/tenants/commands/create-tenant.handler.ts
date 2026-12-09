import { randomBytes } from 'node:crypto';
import { ConflictException, Inject } from '@nestjs/common';
import { PasswordHasher, PasswordResetService } from '@nestjs/authentication';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import {
  BUSINESS_REGISTRATION_PORT,
  RegistrationEmailAlreadyExistsError,
  type BusinessRegistrationPort,
} from '../../../shared/contracts/ports/business-registration.port.js';
import { BusinessRegisteredEvent } from '../../../shared/contracts/events/auth.events.js';
import { CreateTenantCommand } from './create-tenant.command.js';

/**
 * Platform superadmin creates a business and its owner. The owner never sees a
 * password: the account starts with a random one and a reset link is mailed.
 */
@CommandHandler(CreateTenantCommand)
export class CreateTenantHandler implements ICommandHandler<CreateTenantCommand> {
  constructor(
    @Inject(BUSINESS_REGISTRATION_PORT)
    private readonly registration: BusinessRegistrationPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<PasswordHasher, 'hash'>,
    @Inject(PasswordResetService)
    private readonly passwordReset: Pick<PasswordResetService, 'request'>,
    @Inject(EventBus) private readonly events: Pick<EventBus, 'publish'>,
  ) {}

  async execute({ input }: CreateTenantCommand) {
    const passwordHash = await this.passwordHasher.hash(
      randomBytes(32).toString('base64url'),
    );

    let created: Awaited<ReturnType<BusinessRegistrationPort['register']>>;
    try {
      created = await this.registration.register({
        email: input.ownerEmail,
        passwordHash,
        businessName: input.businessName,
        branchName: input.branchName,
        emailVerified: true,
      });
    } catch (error) {
      if (error instanceof RegistrationEmailAlreadyExistsError) {
        throw new ConflictException(
          'Ya existe una cuenta con ese correo electrónico',
        );
      }
      throw error;
    }

    this.passwordReset.request(input.ownerEmail);
    this.events.publish(
      new BusinessRegisteredEvent(
        created.tenantId,
        created.userId,
        created.branchId,
      ),
    );

    return created;
  }
}
