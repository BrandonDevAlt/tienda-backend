import request from 'supertest';
import { createTestApp, type TestContext } from './support/test-app.js';

interface Operation {
  tags?: string[];
  description?: string;
  responses?: Record<string, { description?: string }>;
}
interface Doc {
  tags: { name: string; description?: string }[];
  paths: Record<string, Record<string, Operation>>;
}

describe('OpenAPI documentation (e2e)', () => {
  let ctx: TestContext;
  let doc: Doc;

  beforeAll(async () => {
    ctx = await createTestApp();
    const response = await request(ctx.app.getHttpServer()).get(
      '/openapi.json',
    );
    doc = response.body as Doc;
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('describes every tag in Spanish and English', () => {
    expect(doc.tags.length).toBeGreaterThan(0);
    for (const tag of doc.tags) {
      expect(tag.name).toMatch(/ - /);
      expect(tag.description?.length).toBeGreaterThan(20);
    }
    expect(doc.tags.map((tag) => tag.name)).toContain('Autenticación - Auth');
  });

  it('documents every operation with prerequisites, an example and response texts', () => {
    const tagNames = new Set(doc.tags.map((tag) => tag.name));
    for (const [path, item] of Object.entries(doc.paths)) {
      for (const [method, operation] of Object.entries(item)) {
        const label = `${method.toUpperCase()} ${path}`;
        expect(operation.description, label).toContain('Necesarios');
        expect(operation.description, label).toContain('Ejemplo');
        expect(tagNames.has(operation.tags?.[0] ?? ''), label).toBe(true);
        for (const response of Object.values(operation.responses ?? {})) {
          expect(response.description, label).toBeTruthy();
        }
      }
    }
  });
});
