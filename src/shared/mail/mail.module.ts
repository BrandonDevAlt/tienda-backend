import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  FileTemplateEngine,
  LogMailTransport,
  MailModule as NestMailModule,
  SmtpTransport,
  type MailTransport,
} from '@nestjs/mail';
import { MAIL_PORT } from '../contracts/ports/mail.port.js';
import type { Env } from '../config/env.schema.js';
import { BrevoMailTransport } from './brevo.transport.js';
import { MailjetMailTransport } from './mailjet.transport.js';
import { NestMailAdapter } from './mail.adapter.js';

function createTransport(config: ConfigService<Env, true>): MailTransport {
  switch (config.getOrThrow<Env['MAIL_PROVIDER']>('MAIL_PROVIDER')) {
    case 'brevo':
      return new BrevoMailTransport({
        apiKey: config.getOrThrow<string>('BREVO_API_KEY'),
      });
    case 'mailjet':
      return new MailjetMailTransport({
        apiKey: config.getOrThrow<string>('MAILJET_API_KEY'),
        apiSecret: config.getOrThrow<string>('MAILJET_API_SECRET'),
      });
    case 'smtp':
      return new SmtpTransport({ url: config.getOrThrow<string>('SMTP_URL') });
    case 'log':
      // Dev only (production rejects MAIL_PROVIDER=log): print the body so the
      // verification/reset link can be copied from the console.
      return new LogMailTransport({ body: true });
  }
}

@Module({
  imports: [
    NestMailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        from: `Texflare <${config.getOrThrow<string>('MAIL_FROM')}>`,
        transport: createTransport(config),
        templates: new FileTemplateEngine({
          dir: join(import.meta.dirname, 'templates'),
          layout: 'layout',
        }),
      }),
    }),
  ],
  providers: [
    NestMailAdapter,
    { provide: MAIL_PORT, useExisting: NestMailAdapter },
  ],
  exports: [MAIL_PORT],
})
export class MailAdapterModule {}
