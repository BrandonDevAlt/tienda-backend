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

  it('requires both Mailjet keys whenever the Mailjet provider is selected', () => {
    const base = { ...validDevelopmentEnv, MAIL_PROVIDER: 'mailjet' };
    expect(envSchema.safeParse(base).success).toBe(false);
    expect(envSchema.safeParse({ ...base, MAILJET_API_KEY: 'k' }).success).toBe(
      false,
    );
    expect(
      envSchema.safeParse({
        ...base,
        MAILJET_API_KEY: 'k',
        MAILJET_API_SECRET: 's',
      }).success,
    ).toBe(true);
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

  describe('docs credentials', () => {
    const production = {
      ...validDevelopmentEnv,
      NODE_ENV: 'production',
      COOKIE_SECURE: 'true',
      MAIL_PROVIDER: 'brevo',
      BREVO_API_KEY: 'xkeysib-test',
    };

    it('requires docs credentials in production while docs are enabled', () => {
      expect(envSchema.safeParse(production).success).toBe(false);
      expect(
        envSchema.safeParse({ ...production, DOCS_ENABLED: 'false' }).success,
      ).toBe(true);
      expect(
        envSchema.safeParse({
          ...production,
          DOCS_USER: 'docs-admin',
          DOCS_PASSWORD: 'Str0ng!Passw0rd#2026',
        }).success,
      ).toBe(true);
    });

    it('rejects weak passwords and a user without password', () => {
      for (const DOCS_PASSWORD of [
        'short1!A',
        'alllowercase-password-123!',
        'NoSymbolsInThisPassword123',
      ]) {
        expect(
          envSchema.safeParse({
            ...validDevelopmentEnv,
            DOCS_USER: 'docs-admin',
            DOCS_PASSWORD,
          }).success,
        ).toBe(false);
      }
      expect(
        envSchema.safeParse({ ...validDevelopmentEnv, DOCS_USER: 'docs-admin' })
          .success,
      ).toBe(false);
    });
  });
});
