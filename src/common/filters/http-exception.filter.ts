import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const errorResponses: Record<number, { code: string; message: string }> = {
  [HttpStatus.BAD_REQUEST]: {
    code: 'VALIDATION_ERROR',
    message: 'Los datos enviados no son válidos',
  },
  [HttpStatus.UNAUTHORIZED]: {
    code: 'UNAUTHENTICATED',
    message: 'No estás autenticado',
  },
  [HttpStatus.FORBIDDEN]: {
    code: 'FORBIDDEN',
    message: 'No tienes permiso para realizar esta acción',
  },
  [HttpStatus.NOT_FOUND]: {
    code: 'NOT_FOUND',
    message: 'No se encontró el recurso solicitado',
  },
  [HttpStatus.CONFLICT]: {
    code: 'CONFLICT',
    message: 'La operación entra en conflicto con el estado actual',
  },
  [HttpStatus.UNPROCESSABLE_ENTITY]: {
    code: 'VALIDATION_ERROR',
    message: 'Los datos enviados no son válidos',
  },
  [HttpStatus.TOO_MANY_REQUESTS]: {
    code: 'RATE_LIMITED',
    message: 'Se han realizado demasiadas solicitudes',
  },
  [HttpStatus.SERVICE_UNAVAILABLE]: {
    code: 'SERVICE_UNAVAILABLE',
    message: 'Un servicio requerido no está disponible',
  },
  [HttpStatus.INTERNAL_SERVER_ERROR]: {
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Error interno del servidor',
  },
};

interface ErrorDetail {
  path: string;
  message: string;
}

/** Splits `path: message` strings produced by the Standard Schema pipe. */
function toDetails(messages: string[]): ErrorDetail[] {
  return messages.map((entry) => {
    const separator = entry.indexOf(': ');
    return separator === -1
      ? { path: '', message: entry }
      : {
          path: entry.slice(0, separator),
          message: entry.slice(separator + 2),
        };
  });
}

function readBody(exception: unknown): Record<string, unknown> {
  if (!(exception instanceof HttpException)) {
    return {};
  }
  const body = exception.getResponse();
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)
    : {};
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;
    const error =
      errorResponses[status] ??
      errorResponses[HttpStatus.INTERNAL_SERVER_ERROR];
    const requestId = response.getHeader('x-request-id');

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        'Unhandled request exception',
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    const body = readBody(exception);
    const isClientError = status >= 400 && status < 500;
    const isValidation =
      (status === HttpStatus.BAD_REQUEST ||
        status === HttpStatus.UNPROCESSABLE_ENTITY) &&
      Array.isArray(body.message);
    // A message written by a handler (it differs from Nest's default `error`
    // label) is shown to the user; anything else keeps the generic text.
    const customMessage =
      isClientError &&
      !isValidation &&
      typeof body.message === 'string' &&
      typeof body.error === 'string' &&
      body.message !== body.error
        ? body.message
        : undefined;

    response.status(status).json({
      error: {
        ...error,
        ...(customMessage ? { message: customMessage } : {}),
        details: isValidation ? toDetails(body.message as string[]) : [],
        ...(requestId ? { requestId: String(requestId) } : {}),
      },
    });
  }
}
