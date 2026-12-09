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
    const handler = new SignUpHandler(
      registration,
      passwordHasher,
      emailVerification,
      { publish: vi.fn() },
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

  it('does not send verification when the email already belongs to a user', async () => {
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
    const handler = new SignUpHandler(
      registration,
      passwordHasher,
      emailVerification,
      { publish: vi.fn() },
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
    ).rejects.toThrow('Ya existe una cuenta con ese correo electrónico');

    expect(sendVerification).not.toHaveBeenCalled();
  });
});
