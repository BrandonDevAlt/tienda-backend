import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface DocsCredentials {
  user: string;
  password: string;
}

const digest = (value: string): Buffer =>
  createHash('sha256').update(value).digest();

/** Constant-time comparison; hashing first makes both buffers the same length. */
const safeEqual = (a: string, b: string): boolean =>
  timingSafeEqual(digest(a), digest(b));

function parseBasic(header: string | undefined): DocsCredentials | undefined {
  if (!header?.startsWith('Basic ')) {
    return undefined;
  }
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  return separator === -1
    ? undefined
    : {
        user: decoded.slice(0, separator),
        password: decoded.slice(separator + 1),
      };
}

/** HTTP Basic guard for the OpenAPI document and the Scalar reference. */
export function docsBasicAuth(expected: DocsCredentials) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const given = parseBasic(request.headers.authorization);
    // Evaluate both comparisons so timing does not reveal which one failed.
    const userOk = safeEqual(given?.user ?? '', expected.user);
    const passwordOk = safeEqual(given?.password ?? '', expected.password);

    if (given && userOk && passwordOk) {
      next();
      return;
    }

    response
      .status(401)
      .set({
        'WWW-Authenticate': 'Basic realm="Texflare API docs", charset="UTF-8"',
        'Cache-Control': 'no-store',
      })
      .json({
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Credenciales de documentación requeridas',
        },
      });
  };
}
