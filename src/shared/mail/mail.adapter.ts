import { Injectable } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import type {
  MailPort,
  MailTemplateMessage,
} from '../contracts/ports/mail.port.js';

@Injectable()
export class NestMailAdapter implements MailPort {
  constructor(private readonly mailer: Mailer) {}

  async send(message: MailTemplateMessage): Promise<void> {
    await this.mailer.send({
      to: message.to,
      subject: message.subject,
      template: message.template,
      context: message.context,
      ...(message.locale ? { locale: message.locale } : {}),
    });
  }
}
