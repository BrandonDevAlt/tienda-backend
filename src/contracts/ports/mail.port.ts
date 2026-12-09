export interface MailPort {
  send(input: { to: string; subject: string; text: string }): Promise<void>;
}

export const MAIL_PORT = Symbol('MAIL_PORT');
