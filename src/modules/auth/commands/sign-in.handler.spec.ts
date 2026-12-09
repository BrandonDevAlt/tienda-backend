import { PasswordHasher, SignInService } from '@nestjs/authentication';
import type { UserPort } from '../../../shared/contracts/ports/user.port.js';
import { SignInCommand } from './sign-in.command.js';
import { SignInHandler } from './sign-in.handler.js';

describe('SignInHandler', () => {
  it('checks a dummy hash and rejects an unknown email', async () => {
    const users: UserPort = {
      findCredentialsByEmail: vi.fn().mockResolvedValue(undefined),
      findAuthenticationUser: vi.fn(),
      markEmailVerified: vi.fn(),
      updatePasswordHash: vi.fn(),
    };
    const verifyPassword = vi.fn().mockResolvedValue(false);
    const passwordHasher: Pick<
      PasswordHasher,
      'verify' | 'needsRehash' | 'hash'
    > = {
      verify: verifyPassword,
      needsRehash: vi.fn(),
      hash: vi.fn(),
    };
    const signIn = vi.fn();
    const signInService: Pick<SignInService, 'signIn'> = { signIn };
    const handler = new SignInHandler(users, passwordHasher, signInService, {
      publish: vi.fn(),
    });

    await expect(
      handler.execute(
        new SignInCommand('missing@example.com', 'password-attempt'),
      ),
    ).rejects.toThrow('Correo o contraseña incorrectos');

    expect(verifyPassword).toHaveBeenCalledWith('password-attempt', undefined);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('requires email verification before creating a session', async () => {
    const users: UserPort = {
      findCredentialsByEmail: vi.fn().mockResolvedValue({
        id: 'user-id',
        email: 'owner@example.com',
        passwordHash: 'stored-hash',
        emailVerified: false,
      }),
      findAuthenticationUser: vi.fn(),
      markEmailVerified: vi.fn(),
      updatePasswordHash: vi.fn(),
    };
    const passwordHasher: Pick<
      PasswordHasher,
      'verify' | 'needsRehash' | 'hash'
    > = {
      verify: vi.fn().mockResolvedValue(true),
      needsRehash: vi.fn(),
      hash: vi.fn(),
    };
    const signIn = vi.fn();
    const signInService: Pick<SignInService, 'signIn'> = { signIn };
    const handler = new SignInHandler(users, passwordHasher, signInService, {
      publish: vi.fn(),
    });

    await expect(
      handler.execute(
        new SignInCommand('owner@example.com', 'correct-password'),
      ),
    ).rejects.toThrow('Debes verificar tu correo electrónico');

    expect(signIn).not.toHaveBeenCalled();
  });
});
