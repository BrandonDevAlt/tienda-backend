import { randomUUID } from 'node:crypto';
import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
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
import {
  MAIL_PORT,
  type MailPort,
} from '../../../shared/contracts/ports/mail.port.js';
import type { Env } from '../../../shared/config/env.schema.js';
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
    @Inject(MAIL_PORT)
    private readonly mail: MailPort,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private readonly logger = new Logger(SignUpHandler.name);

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
        // Same answer as a real sign-up so the endpoint cannot be used to
        // enumerate accounts; the owner of the address is told by mail instead.
        await this.notifyAccountExists(input.email);
        return {
          userId: randomUUID(),
          tenantId: randomUUID(),
          branchId: randomUUID(),
          email: input.email,
          emailVerified: false,
        };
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

  private async notifyAccountExists(email: string): Promise<void> {
    try {
      await this.mail.send({
        to: email,
        subject: 'Ya tienes una cuenta',
        template: 'account-exists',
        context: { url: this.config.getOrThrow<string>('APP_URL') },
      });
    } catch (error) {
      this.logger.error(
        'Could not send the account-exists mail',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
