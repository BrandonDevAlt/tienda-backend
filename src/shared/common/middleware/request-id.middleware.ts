import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { runWithRequestContext } from '../logging/request-context.js';

const logger = new Logger('HTTP');

/**
 * Assigns `x-request-id`, exposes it to every log line of the request and
 * writes one access-log record when the response finishes. The query string is
 * never logged (it can carry tokens) and neither are headers or bodies.
 */
export class RequestIdMiddleware {
  use(request: Request, response: Response, next: NextFunction): void {
    const candidate = request.header('x-request-id');
    const requestId =
      candidate && /^[A-Za-z0-9._:-]{1,128}$/.test(candidate)
        ? candidate
        : randomUUID();

    response.setHeader('x-request-id', requestId);

    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
      const path = request.originalUrl.split('?')[0];
      const line = {
        method: request.method,
        path,
        status: response.statusCode,
        durationMs: Math.round(durationMs * 10) / 10,
      };
      const message = `${line.method} ${line.path} ${line.status} ${line.durationMs}ms`;
      runWithRequestContext({ requestId }, () => {
        if (line.status >= 500) logger.error(message);
        else if (line.status >= 400) logger.warn(message);
        else if (path.endsWith('/health') || path.endsWith('/health/ready'))
          logger.debug(message);
        else logger.log(message);
      });
    });

    runWithRequestContext({ requestId }, next);
  }
}
