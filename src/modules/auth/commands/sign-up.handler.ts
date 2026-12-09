import { ConflictException, Inject } from '@nestjs/common';
import {
  EmailVerificationService,
  PasswordHasher,
} from '@nestjs/authentication';
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { BusinessRegisteredEvent } from '../../../shared/contracts/events/auth.events.js';
import {
  BUSINESS_REGISTRATION_PORT,
  RegistrationEmailAlreadyExistsError,
  type BusinessRegistrationPort,
} from '../../../shared/contracts/ports/business-registration.port.js';
import { SignUpCommand } from './sign-up.command.js';

@CommandHandler(SignUpCommand)
export class SignUpHandler implements ICommandHandler<SignUpCommand> {
  constructor(
    @Inject(BUSINESS_REGISTRATION_PORT)
    private readonly registration: BusinessRegistrationPort,
    @Inject(PasswordHasher)
    private readonly passwordHasher: Pick<PasswordHasher, 'hash'>,
    @Inject(EmailVerificationService)
    private readonly emailVerification: Pick<EmailVerificationService, 'send'>,
    @Inject(EventBus)
    private readonly events: Pick<EventBus, 'publish'>,
  ) {}

  async execute(command: SignUpCommand) {
    const { input } = command;
    const passwordHash = await this.passwordHasher.hash(input.password);

    let registration: Awaited<ReturnType<BusinessRegistrationPort['register']>>;
    try {
      registration = await this.registration.register({
        email: input.email,
        passwordHash,
        businessName: input.businessName,
        branchName: input.branchName,
        branchAddress: input.branchAddress,
      });
    } catch (error) {
      if (error instanceof RegistrationEmailAlreadyExistsError) {
        throw new ConflictException(
          'Ya existe una cuenta con ese correo electrónico',
        );
      }

      throw error;
    }

    await this.emailVerification.send({
      id: registration.userId,
      email: input.email,
    });

    this.events.publish(
      new BusinessRegisteredEvent(
        registration.tenantId,
        registration.userId,
        registration.branchId,
      ),
    );

    return {
      ...registration,
      email: input.email,
      emailVerified: false,
    };
  }
}
