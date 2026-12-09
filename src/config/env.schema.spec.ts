import { envSchema } from './env.schema.js';

const validDevelopmentEnv = {
  DATABASE_URL: 'postgresql://tienda:tienda@localhost:5432/tienda',
};

describe('envSchema', () => {
  it('applies defaults and parses boolean environment values', () => {
    const result = envSchema.parse({
      ...validDevelopmentEnv,
      COOKIE_SECURE: 'true',
    });

    expect(result.API_PREFIX).toBe('api/v1');
    expect(result.COOKIE_SECURE).toBe(true);
    expect(result.CURRENCY).toBe('USD');
    expect(result.TZ).toBe('UTC');
  });

  it('rejects production configuration without secure cookies and a JWT secret', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
    });

    expect(result.success).toBe(false);
  });

  it('rejects the log mail transport in production', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      JWT_SECRET: 'a'.repeat(32),
      MAIL_TRANSPORT: 'log',
    });

    expect(result.success).toBe(false);
  });

  it('requires an SMTP URL whenever the SMTP transport is selected', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      MAIL_TRANSPORT: 'smtp',
    });

    expect(result.success).toBe(false);
  });
});
