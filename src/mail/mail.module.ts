import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  LogMailTransport,
  MailModule as NestMailModule,
  SmtpTransport,
} from '@nestjs/mail';
import { MAIL_PORT } from '../contracts/ports/mail.port.js';
import type { Env } from '../config/env.schema.js';
import { NestMailAdapter } from './mail.adapter.js';

@Module({
  imports: [
    NestMailModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        from: config.getOrThrow<string>('MAIL_FROM'),
        transport:
          config.getOrThrow<Env['MAIL_TRANSPORT']>('MAIL_TRANSPORT') === 'smtp'
            ? new SmtpTransport({
                url: config.getOrThrow<string>('SMTP_URL'),
              })
            : new LogMailTransport({ body: false }),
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
