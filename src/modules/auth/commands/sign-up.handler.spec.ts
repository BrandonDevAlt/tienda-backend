import {
  EmailVerificationService,
  PasswordHasher,
} from '@nestjs/authentication';
import { RegistrationEmailAlreadyExistsError } from '../../../shared/contracts/ports/business-registration.port.js';
import type { BusinessRegistrationPort } from '../../../shared/contracts/ports/business-registration.port.js';
import { SignUpCommand } from './sign-up.command.js';
import { SignUpHandler } from './sign-up.handler.js';

describe('SignUpHandler', () => {
  it('stores a password hash and sends verification after registration', async () => {
    const registerBusiness = vi.fn().mockResolvedValue({
      userId: 'user-id',
      tenantId: 'tenant-id',
      branchId: 'branch-id',
    });
    const registration: BusinessRegistrationPort = {
      register: registerBusiness,
    };
    const passwordHasher: Pick<PasswordHasher, 'hash'> = {
      hash: vi.fn().mockResolvedValue('secure-hash'),
    };
    const emailVerification: Pick<EmailVerificationService, 'send'> = {
      send: vi.fn().mockResolvedValue({ expiresAt: new Date() }),
    };
    const mail = { send: vi.fn().mockResolvedValue(undefined) };
    const config = { getOrThrow: vi.fn().mockReturnValue('http://app.test') };
    const handler = new SignUpHandler(
      registration,
      passwordHasher,
      emailVerification,
      { publish: vi.fn() },
      mail,
      config as never,
    );

    await expect(
      handler.execute(
        new SignUpCommand({
          email: 'owner@example.com',
          password: 'a-strong-password',
          businessName: 'Tienda',
          branchName: 'Principal',
        }),
      ),
    ).resolves.toEqual({
      userId: 'user-id',
      tenantId: 'tenant-id',
      branchId: 'branch-id',
      email: 'owner@example.com',
      emailVerified: false,
    });

    expect(registerBusiness).toHaveBeenCalledWith({
      email: 'owner@example.com',
      passwordHash: 'secure-hash',
      businessName: 'Tienda',
      branchName: 'Principal',
      branchAddress: undefined,
    });
    expect(emailVerification.send).toHaveBeenCalledWith({
      id: 'user-id',
      email: 'owner@example.com',
    });
  });

  it('answers like a real sign-up and mails the owner when the email already exists', async () => {
    const registration: BusinessRegistrationPort = {
      register: vi
        .fn()
        .mockRejectedValue(new RegistrationEmailAlreadyExistsError()),
    };
    const sendVerification = vi.fn();
    const passwordHasher: Pick<PasswordHasher, 'hash'> = {
      hash: vi.fn().mockResolvedValue('secure-hash'),
    };
    const emailVerification: Pick<EmailVerificationService, 'send'> = {
      send: sendVerification,
    };
    const mail = { send: vi.fn().mockResolvedValue(undefined) };
    const config = { getOrThrow: vi.fn().mockReturnValue('http://app.test') };
    const handler = new SignUpHandler(
      registration,
      passwordHasher,
      emailVerification,
      { publish: vi.fn() },
      mail,
      config as never,
    );

    await expect(
      handler.execute(
        new SignUpCommand({
          email: 'owner@example.com',
          password: 'a-strong-password',
          businessName: 'Tienda',
          branchName: 'Principal',
        }),
      ),
    ).resolves.toMatchObject({
      email: 'owner@example.com',
      emailVerified: false,
    });

    expect(sendVerification).not.toHaveBeenCalled();
    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'owner@example.com',
        template: 'account-exists',
      }),
    );
  });
});
