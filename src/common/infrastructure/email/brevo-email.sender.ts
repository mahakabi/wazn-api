import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { type EmailSender, type OutgoingEmail } from '../../domain/email-sender';

const ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const TIMEOUT_MS = 10_000;

/** Splits `Wazn <hello@example.com>` (or a bare address) into Brevo's sender shape. */
export function parseSender(from: string): { name?: string; email: string } {
  const match = /^\s*(.*?)\s*<\s*([^>\s]+)\s*>\s*$/.exec(from);
  const address = match?.[2];
  if (address === undefined) return { email: from.trim() };
  const name = (match?.[1] ?? '').replace(/^"|"$/g, '').trim();
  return name ? { name, email: address } : { email: address };
}

/**
 * Sends through Brevo's HTTPS API. For hosts that block outbound SMTP (Railway's Hobby plan
 * blocks ports 25/465/587). MAIL_FROM must be a sender verified in Brevo.
 */
@Injectable()
export class BrevoEmailSender implements EmailSender {
  private readonly apiKey: string;
  private readonly sender: { name?: string; email: string };

  constructor(config: AppConfigService) {
    this.apiKey = config.get('BREVO_API_KEY');
    this.sender = parseSender(config.get('MAIL_FROM'));
  }

  async send(email: OutgoingEmail): Promise<void> {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: {
        'api-key': this.apiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: email.to }],
        subject: email.subject,
        textContent: email.text,
        htmlContent: email.html,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 300);
      throw new Error(`Brevo rejected the email (${response.status}): ${detail}`);
    }
  }
}
