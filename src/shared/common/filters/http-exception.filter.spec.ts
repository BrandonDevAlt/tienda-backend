import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  HttpException,
  type ArgumentsHost,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

function run(exception: unknown) {
  const json = vi.fn();
  const response = {
    getHeader: vi.fn().mockReturnValue('req-1'),
    status: vi.fn().mockReturnValue({ json }),
  };
  const host = {
    switchToHttp: () => ({ getResponse: () => response }),
  } as unknown as ArgumentsHost;

  new HttpExceptionFilter().catch(exception, host);

  return {
    status: response.status.mock.calls[0]?.[0] as number,
    body: json.mock.calls[0]?.[0] as { error: Record<string, unknown> },
  };
}

describe('HttpExceptionFilter', () => {
  it('turns validation messages into path/message details', () => {
    const { status, body } = run(
      new BadRequestException(['email: Invalid email', 'Required']),
    );

    expect(status).toBe(400);
    expect(body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      requestId: 'req-1',
      details: [
        { path: 'email', message: 'Invalid email' },
        { path: '', message: 'Required' },
      ],
    });
  });

  it('shows messages written by handlers and hides default English labels', () => {
    expect(
      run(new ConflictException('Ya existe esa sede')).body.error,
    ).toMatchObject({
      code: 'CONFLICT',
      message: 'Ya existe esa sede',
    });
    expect(run(new NotFoundException()).body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: 'No se encontró el recurso solicitado',
    });
  });

  it('never leaks internals on 500 or the guard English message on 401', () => {
    const internal = run(new Error('secret stack detail'));
    expect(internal.status).toBe(500);
    expect(JSON.stringify(internal.body)).not.toContain('secret');

    const unauthorized = run(
      new HttpException(
        {
          statusCode: 401,
          message: 'Authentication required',
          errorCode: 'missing_credentials',
        },
        401,
      ),
    );
    expect(unauthorized.body.error.message).toBe('No estás autenticado');
  });
});
