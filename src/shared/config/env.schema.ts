import { z } from 'zod';

const booleanFromEnv = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const duration = z.templateLiteral([
  z.number(),
  z.enum(['ms', 's', 'm', 'h', 'd', 'w']),
]);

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
    AUTH_SESSION_ABSOLUTE_TTL: duration.default('14d'),
    AUTH_SESSION_IDLE_TTL: duration.default('3d'),
    AUTH_COOKIE_SAMESITE: z.enum(['lax', 'none', 'strict']).default('lax'),
    JWT_SECRET: z.string().min(32),
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('7d'),
    COOKIE_SECURE: booleanFromEnv,
    MAIL_PROVIDER: z.enum(['log', 'smtp', 'brevo']).default('log'),
    SMTP_URL: z.url().optional(),
    BREVO_API_KEY: z.string().min(1).optional(),
    MAIL_FROM: z.email().default('no-reply@example.com'),
    APP_URL: z.url().default('http://localhost:5173'),
    CORS_ORIGINS: z.string().default('http://localhost:5173'),
    THROTTLE_TTL_SECONDS: z.coerce.number().int().positive().default(60),
    THROTTLE_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    DOCS_ENABLED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((value) => value === 'true'),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  })
  .superRefine((env, context) => {
    if (env.NODE_ENV === 'production' && !env.THROTTLE_ENABLED) {
      context.addIssue({
        code: 'custom',
        message: 'THROTTLE_ENABLED must be true in production',
        path: ['THROTTLE_ENABLED'],
      });
    }

    if (env.NODE_ENV === 'production' && !env.COOKIE_SECURE) {
      context.addIssue({
        code: 'custom',
        message: 'COOKIE_SECURE must be true in production',
        path: ['COOKIE_SECURE'],
      });
    }

    if (env.NODE_ENV === 'production' && env.MAIL_PROVIDER === 'log') {
      context.addIssue({
        code: 'custom',
        message: 'MAIL_PROVIDER cannot be log in production',
        path: ['MAIL_PROVIDER'],
      });
    }

    if (env.MAIL_PROVIDER === 'smtp' && !env.SMTP_URL) {
      context.addIssue({
        code: 'custom',
        message: 'SMTP_URL is required when MAIL_PROVIDER is smtp',
        path: ['SMTP_URL'],
      });
    }

    if (env.MAIL_PROVIDER === 'brevo' && !env.BREVO_API_KEY) {
      context.addIssue({
        code: 'custom',
        message: 'BREVO_API_KEY is required when MAIL_PROVIDER is brevo',
        path: ['BREVO_API_KEY'],
      });
    }
  });

export type Env = z.infer<typeof envSchema>;
