import { BadRequestException } from '@nestjs/common';
import { RequestPasswordResetCommand } from './request-password-reset.command.js';
import { RequestPasswordResetHandler } from './request-password-reset.handler.js';
import { ResetPasswordCommand } from './reset-password.command.js';
import { ResetPasswordHandler } from './reset-password.handler.js';

describe('RequestPasswordResetHandler', () => {
  it('delegates to the service and resolves without a value', async () => {
    const request = vi.fn();
    const handler = new RequestPasswordResetHandler({ request });

    await expect(
      handler.execute(new RequestPasswordResetCommand('a@b.dev')),
    ).resolves.toBeUndefined();
    expect(request).toHaveBeenCalledWith('a@b.dev');
  });
});

describe('ResetPasswordHandler', () => {
  it('rejects an invalid or spent token', async () => {
    const handler = new ResetPasswordHandler({
      reset: vi.fn().mockResolvedValue(null),
    });

    await expect(
      handler.execute(new ResetPasswordCommand('bad', 'long-enough-password')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a valid token', async () => {
    const reset = vi.fn().mockResolvedValue({ userId: 'u1' });
    const handler = new ResetPasswordHandler({ reset });

    await expect(
      handler.execute(new ResetPasswordCommand('ok', 'long-enough-password')),
    ).resolves.toBeUndefined();
    expect(reset).toHaveBeenCalledWith('ok', 'long-enough-password');
  });
});
