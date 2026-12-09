import { ExpressAdapter } from '@nestjs/platform-express';
import type { Express } from 'express';
import request from 'supertest';
import { docsBasicAuth } from './docs-basic-auth.middleware.js';

const credentials = { user: 'docs-admin', password: 'Str0ng!Passw0rd#2026' };

// `express` is not a direct dependency: it is only pulled in by
// `@nestjs/platform-express`. Build the app from the adapter that Nest already
// uses so strict package managers (pnpm, CI) can resolve it too.
function buildApp() {
  const app = new ExpressAdapter().getInstance<Express>();
  app.use(['/openapi.json', '/reference'], docsBasicAuth(credentials));
  app.get('/openapi.json', (_req, res) => res.json({ ok: true }));
  app.get('/reference', (_req, res) => res.send('reference'));
  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  return app;
}

const basic = (user: string, password: string) =>
  `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`;

describe('docsBasicAuth', () => {
  it('rejects requests without credentials and asks for Basic auth', async () => {
    const response = await request(buildApp()).get('/openapi.json').expect(401);
    expect(response.headers['www-authenticate']).toContain('Basic');
  });

  it('rejects a wrong password or user', async () => {
    const app = buildApp();
    await request(app)
      .get('/reference')
      .set('Authorization', basic(credentials.user, 'wrong'))
      .expect(401);
    await request(app)
      .get('/reference')
      .set('Authorization', basic('other', credentials.password))
      .expect(401);
  });

  it('rejects a malformed header', async () => {
    await request(buildApp())
      .get('/openapi.json')
      .set('Authorization', 'Bearer abc')
      .expect(401);
  });

  it('allows the right credentials and leaves other routes open', async () => {
    const app = buildApp();
    await request(app)
      .get('/openapi.json')
      .set('Authorization', basic(credentials.user, credentials.password))
      .expect(200);
    await request(app).get('/health').expect(200);
  });
});
