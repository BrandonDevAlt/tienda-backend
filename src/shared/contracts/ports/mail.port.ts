export type MailTemplateName =
  'email-verification' | 'password-reset' | 'account-exists';

export interface MailTemplateMessage {
  to: string;
  subject: string;
  template: MailTemplateName;
  context: Record<string, string>;
  locale?: string;
}

/**
 * Domain-facing mail contract. Providers (log, SMTP, Brevo, ...) live behind
 * this port and are selected with `MAIL_PROVIDER`.
 */
export interface MailPort {
  send(message: MailTemplateMessage): Promise<void>;
}

export const MAIL_PORT = Symbol('MAIL_PORT');
