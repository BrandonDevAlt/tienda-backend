import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../app.module.js';
import { configureApp } from '../../app.setup.js';

/** Boots the app on a random port, downloads `/openapi.json` and writes it to disk. */
async function exportOpenApi(target: string): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0);

  try {
    const response = await fetch(`${await app.getUrl()}/openapi.json`);
    if (!response.ok) {
      throw new Error(`/openapi.json answered ${response.status}`);
    }
    const document: unknown = await response.json();
    const path = resolve(target);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, `${JSON.stringify(document, null, 2)}\n`);
    console.info(`OpenAPI written to ${path}`);
  } finally {
    await app.close();
  }
}

try {
  await exportOpenApi(process.argv[2] ?? '../docs/api/openapi.json');
} catch (error) {
  console.error(error);
  process.exit(1);
}
