import { envSchema } from './env.schema.js';

const validDevelopmentEnv = {
  DATABASE_URL: 'postgresql://tienda:tienda@localhost:5432/tienda',
  JWT_SECRET: 'a'.repeat(32),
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

  it('rejects production configuration without secure cookies', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
    });

    expect(result.success).toBe(false);
  });

  it('rejects the log mail provider in production', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      MAIL_PROVIDER: 'log',
    });

    expect(result.success).toBe(false);
  });

  it('requires an SMTP URL whenever the SMTP provider is selected', () => {
    const result = envSchema.safeParse({
      ...validDevelopmentEnv,
      MAIL_PROVIDER: 'smtp',
    });

    expect(result.success).toBe(false);
  });

  it('requires a Brevo API key whenever the Brevo provider is selected', () => {
    const missing = envSchema.safeParse({
      ...validDevelopmentEnv,
      MAIL_PROVIDER: 'brevo',
    });
    const present = envSchema.safeParse({
      ...validDevelopmentEnv,
      MAIL_PROVIDER: 'brevo',
      BREVO_API_KEY: 'xkeysib-test',
    });

    expect(missing.success).toBe(false);
    expect(present.success).toBe(true);
  });

  it('requires a JWT secret of at least 32 characters', () => {
    const result = envSchema.safeParse({
      DATABASE_URL: validDevelopmentEnv.DATABASE_URL,
      JWT_SECRET: 'short',
    });

    expect(result.success).toBe(false);
  });
});
