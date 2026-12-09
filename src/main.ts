import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { AppLogger } from './shared/common/logging/app-logger.js';
import type { Env } from './shared/config/env.schema.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService<Env, true>);
  app.useLogger(
    new AppLogger({
      level: config.getOrThrow<'debug' | 'info' | 'warn' | 'error'>(
        'LOG_LEVEL',
      ),
      json: config.getOrThrow<string>('NODE_ENV') === 'production',
    }),
  );
  configureApp(app);

  await app.listen(config.getOrThrow<number>('PORT'));
}

await bootstrap();
