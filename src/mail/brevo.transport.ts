import {
  MailTransport,
  type MailAddress,
  type MailMessage,
  type MailTransportResult,
  type MailTransportSendOptions,
} from '@nestjs/mail';

export interface BrevoTransportOptions {
  apiKey: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

interface BrevoAddress {
  email: string;
  name?: string;
}

function toBrevoAddress({ address, name }: MailAddress): BrevoAddress {
  return name ? { email: address, name } : { email: address };
}

/** Brevo transactional email API (`POST /v3/smtp/email`). No SDK needed. */
export class BrevoMailTransport extends MailTransport {
  private readonly url: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(options: BrevoTransportOptions) {
    super();
    if (!options.apiKey) {
      throw new TypeError('BrevoMailTransport requires an API key');
    }
    this.apiKey = options.apiKey;
    this.url = `${(options.baseUrl ?? 'https://api.brevo.com').replace(/\/+$/, '')}/v3/smtp/email`;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  async send(
    message: MailMessage,
    { signal }: MailTransportSendOptions,
  ): Promise<MailTransportResult> {
    const [replyTo] = message.replyTo;
    const body = {
      sender: toBrevoAddress(message.from),
      to: message.to.map(toBrevoAddress),
      ...(message.cc.length ? { cc: message.cc.map(toBrevoAddress) } : {}),
      ...(message.bcc.length ? { bcc: message.bcc.map(toBrevoAddress) } : {}),
      ...(replyTo ? { replyTo: toBrevoAddress(replyTo) } : {}),
      subject: message.subject,
      ...(message.html !== undefined ? { htmlContent: message.html } : {}),
      ...(message.text !== undefined ? { textContent: message.text } : {}),
    };

    const response = await this.fetchImpl(this.url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'api-key': this.apiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const payload: unknown = await response.json().catch(() => undefined);

    if (!response.ok) {
      const detail =
        typeof payload === 'object' && payload !== null && 'message' in payload
          ? String(payload.message)
          : response.statusText;
      throw new Error(
        `Brevo rejected the message (${response.status}): ${detail}`,
      );
    }

    const messageId =
      typeof payload === 'object' && payload !== null && 'messageId' in payload
        ? String(payload.messageId)
        : undefined;

    return {
      accepted: message.to.map((recipient) => recipient.address),
      ...(messageId ? { providerMessageId: messageId } : {}),
    };
  }
}
