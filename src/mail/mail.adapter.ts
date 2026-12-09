import { Injectable } from '@nestjs/common';
import { Mailer } from '@nestjs/mail';
import type { MailPort } from '../contracts/ports/mail.port.js';

@Injectable()
export class NestMailAdapter implements MailPort {
  constructor(private readonly mailer: Mailer) {}

  async send(input: { to: string; subject: string; text: string }): Promise<void> {
    await this.mailer.send(input);
  }
}
