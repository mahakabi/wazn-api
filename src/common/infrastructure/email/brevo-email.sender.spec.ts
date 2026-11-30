import { BrevoEmailSender, parseSender } from './brevo-email.sender';
import { type AppConfigService } from '../../../config/app-config.service';

describe('parseSender', () => {
  it('splits a display name and address', () => {
    expect(parseSender('Wazn <hello@wazn.sa>')).toEqual({ name: 'Wazn', email: 'hello@wazn.sa' });
    expect(parseSender('"Wazn Team" <a@b.co>')).toEqual({ name: 'Wazn Team', email: 'a@b.co' });
  });

  it('accepts a bare address', () => {
    expect(parseSender('hello@wazn.sa')).toEqual({ email: 'hello@wazn.sa' });
  });
});

describe('BrevoEmailSender', () => {
  const config = {
    get: (key: string) => (key === 'BREVO_API_KEY' ? 'key-123' : 'Wazn <hello@wazn.sa>'),
  } as unknown as AppConfigService;
  const email = { to: 'm@x.co', subject: 'Code', text: '123456', html: '<b>123456</b>' };
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  it('posts the email to Brevo with the API key', async () => {
    const fetchMock = jest.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    global.fetch = fetchMock;
    await new BrevoEmailSender(config).send(email);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect((init.headers as Record<string, string>)['api-key']).toBe('key-123');
    expect(JSON.parse(init.body as string)).toEqual({
      sender: { name: 'Wazn', email: 'hello@wazn.sa' },
      to: [{ email: 'm@x.co' }],
      subject: 'Code',
      textContent: '123456',
      htmlContent: '<b>123456</b>',
    });
  });

  it('throws when Brevo refuses', async () => {
    global.fetch = jest.fn().mockResolvedValue(new Response('bad sender', { status: 400 }));
    await expect(new BrevoEmailSender(config).send(email)).rejects.toThrow('400');
  });
});
