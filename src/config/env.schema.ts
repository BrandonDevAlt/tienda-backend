import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(['development', 'test', 'production'])
      .default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    API_PREFIX: z.string().default('api/v1'),
    LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
    CURRENCY: z.literal('USD').default('USD'),
    TZ: z.literal('UTC').default('UTC'),
    DATABASE_URL: z.url(),
    TEST_DATABASE_URL: z.url().optional(),
    AUTH_SESSION_ABSOLUTE_TTL: z.string().default('14d'),
    AUTH_SESSION_IDLE_TTL: z.string().default('3d'),
    AUTH_COOKIE_SAMESITE: z.enum(['lax', 'none', 'strict']).default('lax'),
    JWT_SECRET: z.string().min(32).optional(),
    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL: z.string().default('7d'),
    COOKIE_SECURE: booleanFromEnv,
    MAIL_TRANSPORT: z.enum(['log', 'smtp']).default('log'),
    SMTP_URL: z.url().optional(),
    MAIL_FROM: z.email().default('no-reply@example.com'),
    APP_URL: z.url().default('http://localhost:5173'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    THROTTLE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
      context.addIssue({
        code: 'custom',
        message: 'COOKIE_SECURE must be true in production',
        path: ['COOKIE_SECURE'],
      });
    }

    if (env.NODE_ENV === 'production' && !env.JWT_SECRET) {
      context.addIssue({
        code: 'custom',
        message: 'JWT_SECRET is required in production',
        path: ['JWT_SECRET'],
      });
    }

    if (env.NODE_ENV === 'production' && env.MAIL_TRANSPORT === 'log') {
      context.addIssue({
        code: 'custom',
        message: 'MAIL_TRANSPORT cannot be log in production',
        path: ['MAIL_TRANSPORT'],
      });
    }

    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_URL) {
      context.addIssue({
        code: 'custom',
        message: 'SMTP_URL is required when MAIL_TRANSPORT is smtp',
        path: ['SMTP_URL'],
      });
    }
  });

export type Env = z.infer<typeof envSchema>;
