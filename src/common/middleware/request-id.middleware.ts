import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export class RequestIdMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const candidate = request.header('x-request-id');
    const requestId =
      candidate && /^[A-Za-z0-9._:-]{1,128}$/.test(candidate)
        ? candidate
        : randomUUID();

    response.setHeader('x-request-id', requestId);
    next();
  }
}
