import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import {
  FileTemplateEngine,
  InMemoryMailTransport,
  MailModule,
  type MailTransport,
} from '@nestjs/mail';
import { BrevoMailTransport } from './brevo.transport.js';
import { MailjetMailTransport } from './mailjet.transport.js';
import { NestMailAdapter } from './mail.adapter.js';

async function createAdapter(transport: MailTransport) {
  const moduleRef = await Test.createTestingModule({
    imports: [
      MailModule.forRoot({
        from: 'Texflare <no-reply@tienda.test>',
        transport,
        templates: new FileTemplateEngine({
          dir: join(import.meta.dirname, 'templates'),
          layout: 'layout',
        }),
      }),
    ],
    providers: [NestMailAdapter],
  }).compile();

  return moduleRef.get(NestMailAdapter);
}

describe('NestMailAdapter', () => {
  it('renders the verification template with the link in html and text', async () => {
    const transport = new InMemoryMailTransport();
    const adapter = await createAdapter(transport);

    await adapter.send({
      to: 'owner@tienda.test',
      subject: 'Verifica tu correo electrónico',
      template: 'email-verification',
      context: { url: 'https://app.tienda.test/verify-email?token=abc' },
    });

    const sent = transport.assertSent({ to: 'owner@tienda.test' });
    expect(sent.message.html).toContain(
      'href="https://app.tienda.test/verify-email?token=abc"',
    );
    expect(sent.message.text).toContain(
      'https://app.tienda.test/verify-email?token=abc',
    );
  });

  it('renders the password reset template', async () => {
    const transport = new InMemoryMailTransport();
    const adapter = await createAdapter(transport);

    await adapter.send({
      to: 'owner@tienda.test',
      subject: 'Restablece tu contraseña',
      template: 'password-reset',
      context: { url: 'https://app.tienda.test/reset-password?token=xyz' },
    });

    const sent = transport.assertSent({ to: 'owner@tienda.test' });
    expect(sent.message.html).toContain('Cambiar contraseña');
    expect(sent.message.text).toContain('reset-password?token=xyz');
  });
});

describe('BrevoMailTransport', () => {
  it('posts the rendered message to the Brevo transactional API', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ messageId: '<brevo-1>' }), {
          status: 201,
        }),
      ),
    );
    const adapter = await createAdapter(
      new BrevoMailTransport({ apiKey: 'xkeysib-test', fetch: fetchMock }),
    );

    await adapter.send({
      to: 'owner@tienda.test',
      subject: 'Verifica tu correo electrónico',
      template: 'email-verification',
      context: { url: 'https://app.tienda.test/verify-email?token=abc' },
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.headers).toMatchObject({ 'api-key': 'xkeysib-test' });
    const body = JSON.parse(init?.body as string) as Record<string, unknown>;
    expect(body).toMatchObject({
      sender: { email: 'no-reply@tienda.test', name: 'Texflare' },
      to: [{ email: 'owner@tienda.test' }],
      subject: 'Verifica tu correo electrónico',
    });
    expect(String(body.htmlContent)).toContain('verify-email?token=abc');
  });

  it('fails when Brevo rejects the message', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ message: 'Key not found' }), {
          status: 401,
        }),
      ),
    );
    const adapter = await createAdapter(
      new BrevoMailTransport({ apiKey: 'bad', fetch: fetchMock }),
    );

    await expect(
      adapter.send({
        to: 'owner@tienda.test',
        subject: 's',
        template: 'password-reset',
        context: { url: 'https://app.tienda.test/x' },
      }),
    ).rejects.toThrow(/Brevo rejected the message \(401\)/);
  });
});

describe('MailjetMailTransport', () => {
  it('posts the rendered message to the Mailjet Send API over HTTPS', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            Messages: [{ Status: 'success', To: [{ MessageID: 42 }] }],
          }),
          { status: 200 },
        ),
      ),
    );
    const adapter = await createAdapter(
      new MailjetMailTransport({
        apiKey: 'key',
        apiSecret: 'secret',
        fetch: fetchMock,
      }),
    );

    await adapter.send({
      to: 'owner@tienda.test',
      subject: 'Verifica tu correo electrónico',
      template: 'email-verification',
      context: { url: 'https://app.tienda.test/verify-email?token=abc' },
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.mailjet.com/v3.1/send');
    expect(init?.headers).toMatchObject({
      authorization: `Basic ${Buffer.from('key:secret').toString('base64')}`,
    });
    const body = JSON.parse(init?.body as string) as {
      Messages: Record<string, unknown>[];
    };
    expect(body.Messages[0]).toMatchObject({
      From: { Email: 'no-reply@tienda.test', Name: 'Texflare' },
      To: [{ Email: 'owner@tienda.test' }],
      Subject: 'Verifica tu correo electrónico',
    });
    expect(String(body.Messages[0]?.HTMLPart)).toContain(
      'verify-email?token=abc',
    );
  });

  it('fails when Mailjet rejects the message, even with a per-message error', async () => {
    const fetchMock = vi.fn<typeof globalThis.fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            Messages: [
              {
                Status: 'error',
                Errors: [{ ErrorMessage: 'Sender not verified' }],
              },
            ],
          }),
          { status: 400 },
        ),
      ),
    );
    const adapter = await createAdapter(
      new MailjetMailTransport({
        apiKey: 'key',
        apiSecret: 'secret',
        fetch: fetchMock,
      }),
    );

    await expect(
      adapter.send({
        to: 'owner@tienda.test',
        subject: 's',
        template: 'password-reset',
        context: { url: 'https://app.tienda.test/x' },
      }),
    ).rejects.toThrow(
      /Mailjet rejected the message \(400\): Sender not verified/,
    );
  });
});
