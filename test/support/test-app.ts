import { randomUUID } from 'node:crypto';
import process from 'node:process';
import type { Type } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import pg from 'pg';
import request from 'supertest';
import type { Env } from '../../src/shared/config/env.schema.js';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import {
  MAIL_PORT,
  type MailPort,
  type MailTemplateMessage,
} from '../../src/shared/contracts/ports/mail.port.js';
import type { TenantRole } from '../../src/shared/contracts/ports/user.port.js';
import * as schema from '../../src/shared/database/schema/index.js';

export const PASSWORD = 'test-password-123';

export class Mailbox implements MailPort {
  readonly sent: MailTemplateMessage[] = [];

  send(message: MailTemplateMessage): Promise<void> {
    this.sent.push(message);
    return Promise.resolve();
  }

  /** The token of the latest mail of a template sent to an address. */
  tokenFor(to: string, template: MailTemplateMessage['template']): string {
    const message = [...this.sent]
      .reverse()
      .find((item) => item.to === to && item.template === template);
    const token = message
      ? new URL(message.context.url ?? '').searchParams.get('token')
      : null;
    if (!token) {
      throw new Error(`No ${template} mail for ${to}`);
    }

    return token;
  }
}

export interface TestContext {
  app: Awaited<ReturnType<typeof createTestApp>>['app'];
  mailbox: Mailbox;
  db: ReturnType<typeof drizzle<typeof schema>>;
  close(): Promise<void>;
}

export async function createTestApp(
  options: { controllers?: Type[]; realThrottler?: boolean } = {},
) {
  const mailbox = new Mailbox();
  const builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: options.controllers ?? [],
  })
    .overrideProvider(MAIL_PORT)
    .useValue(mailbox)
    // Low scrypt cost keeps the suite fast; production uses the defaults.
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }));

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  // Throttling is off for the suite (setup-env); the rate-limit spec turns it on.
  app
    .get(ConfigService<Env, true>)
    .set('THROTTLE_ENABLED', options.realThrottler === true);

  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  return {
    app,
    mailbox,
    db,
    async close() {
      await app.close();
      await pool.end();
    },
  };
}

export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@e2e.test`;
}

/** Registers a business, verifies the email and returns a signed-in agent. */
export async function registerOwner(
  ctx: Pick<Awaited<ReturnType<typeof createTestApp>>, 'app' | 'mailbox'>,
  label: string,
) {
  const email = uniqueEmail(label);
  const server = ctx.app.getHttpServer();

  const signUp = await request(server)
    .post('/api/v1/auth/sign-up')
    .send({
      email,
      password: PASSWORD,
      businessName: `Negocio ${label}`,
      branchName: `Sede ${label}`,
    })
    .expect(201);

  await request(server)
    .post('/api/v1/auth/verify-email')
    .send({ token: ctx.mailbox.tokenFor(email, 'email-verification') })
    .expect(200);

  const agent = request.agent(server);
  await agent
    .post('/api/v1/auth/sign-in')
    .send({ email, password: PASSWORD })
    .expect(200);

  const body = signUp.body as {
    userId: string;
    tenantId: string;
    branchId: string;
  };

  return { agent, email, ...body };
}

/** Adds a verified user with the given roles to a tenant, bypassing the API. */
export async function addMember(
  ctx: Pick<Awaited<ReturnType<typeof createTestApp>>, 'db'>,
  tenantId: string,
  label: string,
  roles: TenantRole[],
) {
  const email = uniqueEmail(label);
  const passwordHash = await new PasswordHasher({ logN: 10 }).hash(PASSWORD);
  const [user] = await ctx.db
    .insert(schema.users)
    .values({ email, passwordHash, emailVerified: true })
    .returning({ id: schema.users.id });
  const [membership] = await ctx.db
    .insert(schema.memberships)
    .values({ userId: user?.id ?? '', tenantId })
    .returning({ id: schema.memberships.id });
  for (const role of roles) {
    await ctx.db.insert(schema.membershipRoles).values({
      tenantId,
      membershipId: membership?.id ?? '',
      role,
    });
  }

  return { email, userId: user?.id ?? '', membershipId: membership?.id ?? '' };
}

export async function makeSuperadmin(
  ctx: Pick<Awaited<ReturnType<typeof createTestApp>>, 'db'>,
  userId: string,
) {
  await ctx.db
    .update(schema.users)
    .set({ isSuperadmin: true })
    .where(eq(schema.users.id, userId));
}

export async function signInAgent(
  app: TestContext['app'],
  email: string,
  password = PASSWORD,
) {
  const agent = request.agent(app.getHttpServer());
  await agent
    .post('/api/v1/auth/sign-in')
    .send({ email, password })
    .expect(200);

  return agent;
}
