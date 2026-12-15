import {
  MailTransport,
  type MailAddress,
  type MailMessage,
  type MailTransportResult,
  type MailTransportSendOptions,
} from '@nestjs/mail';

export interface MailjetTransportOptions {
  apiKey: string;
  apiSecret: string;
  baseUrl?: string;
  fetch?: typeof globalThis.fetch;
}

function toMailjetAddress({ address, name }: MailAddress) {
  return name ? { Email: address, Name: name } : { Email: address };
}

/**
 * Mailjet Send API v3.1 over HTTPS (port 443). Hosts such as Render's free
 * tier block outbound SMTP ports (25, 465, 587), so SMTP times out there.
 */
export class MailjetMailTransport extends MailTransport {
  private readonly url: string;
  private readonly authorization: string;
  private readonly fetchImpl: typeof globalThis.fetch;

  constructor(options: MailjetTransportOptions) {
    super();
    if (!options.apiKey || !options.apiSecret) {
      throw new TypeError(
        'MailjetMailTransport requires an API key and secret',
      );
    }
    this.authorization = `Basic ${Buffer.from(`${options.apiKey}:${options.apiSecret}`).toString('base64')}`;
    this.url = `${(options.baseUrl ?? 'https://api.mailjet.com').replace(/\/+$/, '')}/v3.1/send`;
    this.fetchImpl = options.fetch ?? globalThis.fetch;
  }

  async send(
    message: MailMessage,
    { signal }: MailTransportSendOptions,
  ): Promise<MailTransportResult> {
    const [replyTo] = message.replyTo;
    const body = {
      Messages: [
        {
          From: toMailjetAddress(message.from),
          To: message.to.map(toMailjetAddress),
          ...(message.cc.length
            ? { Cc: message.cc.map(toMailjetAddress) }
            : {}),
          ...(message.bcc.length
            ? { Bcc: message.bcc.map(toMailjetAddress) }
            : {}),
          ...(replyTo ? { ReplyTo: toMailjetAddress(replyTo) } : {}),
          Subject: message.subject,
          ...(message.html !== undefined ? { HTMLPart: message.html } : {}),
          ...(message.text !== undefined ? { TextPart: message.text } : {}),
        },
      ],
    };

    const response = await this.fetchImpl(this.url, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        authorization: this.authorization,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal,
    });

    const payload: unknown = await response.json().catch(() => undefined);
    const first = firstMessage(payload);

    if (!response.ok || first?.Status === 'error') {
      throw new Error(
        `Mailjet rejected the message (${response.status}): ${errorDetail(payload, first) ?? response.statusText}`,
      );
    }

    const messageId = first?.To?.[0]?.MessageID;
    return {
      accepted: message.to.map((recipient) => recipient.address),
      ...(messageId !== undefined
        ? { providerMessageId: String(messageId) }
        : {}),
    };
  }
}

interface MailjetResult {
  Status?: string;
  To?: { MessageID?: number | string }[];
  Errors?: { ErrorMessage?: string }[];
}

function firstMessage(payload: unknown): MailjetResult | undefined {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'Messages' in payload
  ) {
    const messages = (payload as { Messages?: unknown }).Messages;
    if (Array.isArray(messages)) {
      return messages[0] as MailjetResult | undefined;
    }
  }
  return undefined;
}

function errorDetail(
  payload: unknown,
  first: MailjetResult | undefined,
): string | undefined {
  const fromMessage = first?.Errors?.[0]?.ErrorMessage;
  if (fromMessage) return fromMessage;
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'ErrorMessage' in payload
  ) {
    return String((payload as { ErrorMessage: unknown }).ErrorMessage);
  }
  return undefined;
}
