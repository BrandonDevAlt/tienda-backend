import { Controller, Get } from '@nestjs/common';
import request from 'supertest';
import {
  PASSWORD,
  createTestApp,
  registerOwner,
  uniqueEmail,
  type TestContext,
} from './support/test-app.js';

@Controller('__e2e')
class UndeclaredController {
  // Deliberately declares no @Can / @Public: authorization must deny it.
  @Get('undeclared')
  undeclared() {
    return { ok: true };
  }
}

describe('Auth (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp({ controllers: [UndeclaredController] });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('registers a business, requires email verification, then signs in', async () => {
    const server = ctx.app.getHttpServer();
    const email = uniqueEmail('flow');

    await request(server)
      .post('/api/v1/auth/sign-up')
      .send({
        email,
        password: PASSWORD,
        businessName: 'Flujo SA',
        branchName: 'Central',
      })
      .expect(201);

    await request(server)
      .post('/api/v1/auth/sign-in')
      .send({ email, password: PASSWORD })
      .expect(403);

    await request(server)
      .post('/api/v1/auth/verify-email')
      .send({ token: ctx.mailbox.tokenFor(email, 'email-verification') })
      .expect(200);

    const agent = request.agent(server);
    await agent
      .post('/api/v1/auth/sign-in')
      .send({ email, password: PASSWORD })
      .expect(200);

    const me = await agent.get('/api/v1/auth/me').expect(200);
    expect(me.body).toMatchObject({
      email,
      emailVerified: true,
      roles: ['owner'],
      memberships: [{ tenantName: 'Flujo SA', isOwner: true }],
    });
    expect(me.body).not.toHaveProperty('passwordHash');

    await agent.post('/api/v1/auth/sign-out').expect(204);
    await agent.get('/api/v1/auth/me').expect(401);
  });

  it('answers a wrong password and an unknown email with the same 401', async () => {
    const owner = await registerOwner(ctx, 'wrongpw');
    const server = ctx.app.getHttpServer();

    const wrong = await request(server)
      .post('/api/v1/auth/sign-in')
      .send({ email: owner.email, password: 'definitely-wrong-1' })
      .expect(401);
    const unknown = await request(server)
      .post('/api/v1/auth/sign-in')
      .send({ email: uniqueEmail('ghost'), password: 'definitely-wrong-1' })
      .expect(401);

    expect(wrong.body).toEqual({
      error: expect.objectContaining({ code: 'UNAUTHENTICATED' }),
    });
    expect((unknown.body as { error: { code: string } }).error.code).toBe(
      (wrong.body as { error: { code: string } }).error.code,
    );
  });

  it('answers a duplicate sign-up like a new one and mails the owner', async () => {
    const owner = await registerOwner(ctx, 'dup');

    await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/sign-up')
      .send({
        email: owner.email.toUpperCase(),
        password: PASSWORD,
        businessName: 'Otro',
        branchName: 'Otra',
      })
      .expect(201);

    expect(
      ctx.mailbox.sent.some(
        (mail) =>
          mail.template === 'account-exists' &&
          mail.to.toLowerCase() === owner.email.toLowerCase(),
      ),
    ).toBe(true);
  });

  it('reports validation errors with path and message details', async () => {
    const response = await request(ctx.app.getHttpServer())
      .post('/api/v1/auth/sign-in')
      .send({ email: 'not-an-email' })
      .expect(400);

    expect(response.body).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
        details: expect.arrayContaining([
          expect.objectContaining({ path: 'email' }),
        ]),
      },
    });
  });

  it('returns 401 without credentials and the standard error shape', async () => {
    const response = await request(ctx.app.getHttpServer())
      .get('/api/v1/branches')
      .expect(401);

    expect(response.body).toMatchObject({
      error: { code: 'UNAUTHENTICATED', details: [] },
    });
  });

  it('denies by default a route that declares no check', async () => {
    const owner = await registerOwner(ctx, 'deny');

    await owner.agent.get('/api/v1/__e2e/undeclared').expect(403);
  });

  it('resets a password with a single-use link and revokes sessions', async () => {
    const owner = await registerOwner(ctx, 'reset');
    const server = ctx.app.getHttpServer();

    await request(server)
      .post('/api/v1/auth/password/forgot')
      .send({ email: uniqueEmail('nobody') })
      .expect(204);
    await request(server)
      .post('/api/v1/auth/password/forgot')
      .send({ email: owner.email })
      .expect(204);
    await vi.waitFor(() => ctx.mailbox.tokenFor(owner.email, 'password-reset'));
    const token = ctx.mailbox.tokenFor(owner.email, 'password-reset');

    await request(server)
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'brand-new-password-1' })
      .expect(204);
    await request(server)
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'brand-new-password-2' })
      .expect(400);

    await owner.agent.get('/api/v1/auth/me').expect(401);
    await request(server)
      .post('/api/v1/auth/sign-in')
      .send({ email: owner.email, password: 'brand-new-password-1' })
      .expect(200);
  });

  it('issues bearer tokens, rotates them and detects refresh token reuse', async () => {
    const owner = await registerOwner(ctx, 'bearer');
    const server = ctx.app.getHttpServer();

    const issued = await request(server)
      .post('/api/v1/auth/token')
      .send({ email: owner.email, password: PASSWORD })
      .expect(200);
    const { accessToken, refreshToken } = issued.body as {
      accessToken: string;
      refreshToken: string;
    };

    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          email: owner.email,
          activeTenantId: owner.tenantId,
        });
      });

    const rotated = await request(server)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken })
      .expect(200);
    const next = (rotated.body as { refreshToken: string }).refreshToken;

    await request(server)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken })
      .expect(401);
    // Reuse revoked the whole family: the newer token stops working too.
    await request(server)
      .post('/api/v1/auth/token/refresh')
      .send({ refreshToken: next })
      .expect(401);

    await request(server)
      .get('/api/v1/auth/me')
      .set('authorization', 'Bearer garbage')
      .expect(401);
  });

  it('records audit entries for sign-up and sign-in', async () => {
    const owner = await registerOwner(ctx, 'audit');

    await vi.waitFor(async () => {
      const rows = await ctx.db.query.auditLog.findMany({
        where: (log, { eq }) => eq(log.actorUserId, owner.userId),
      });
      expect(rows.map((row) => row.action).sort()).toEqual([
        'business.registered',
        'user.signed_in',
      ]);
    });
  });
});
