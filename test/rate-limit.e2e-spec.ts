import request from 'supertest';
import {
  createTestApp,
  uniqueEmail,
  type TestContext,
} from './support/test-app.js';

describe('Rate limiting (e2e)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp({ realThrottler: true });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('throttles sign-in after 10 attempts per minute', async () => {
    const server = ctx.app.getHttpServer();
    const email = uniqueEmail('throttle');
    const statuses: number[] = [];

    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await request(server)
        .post('/api/v1/auth/sign-in')
        .send({ email, password: 'whatever-password-1' });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });
});
