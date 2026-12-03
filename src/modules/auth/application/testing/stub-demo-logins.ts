import { type DemoLogins } from '../../domain/ports/demo-logins';
import { type EmailAddress } from '../../domain/email-address';

export class StubDemoLogins implements DemoLogins {
  constructor(private readonly codes: Readonly<Record<string, string>> = {}) {}

  codeFor(email: EmailAddress): string | null {
    return this.codes[email.value] ?? null;
  }
}
