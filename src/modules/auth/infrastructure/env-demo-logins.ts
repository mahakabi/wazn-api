import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { type DemoLogins } from '../domain/ports/demo-logins';
import { type EmailAddress } from '../domain/email-address';

/** DEMO_LOGIN_EMAILS (comma-separated) sign in with DEMO_LOGIN_CODE; both empty = off. */
@Injectable()
export class EnvDemoLogins implements DemoLogins {
  private readonly emails: ReadonlySet<string>;
  private readonly code: string;

  constructor(config: AppConfigService) {
    this.code = config.get('DEMO_LOGIN_CODE');
    this.emails = new Set(this.code === '' ? [] : config.get('DEMO_LOGIN_EMAILS'));
  }

  codeFor(email: EmailAddress): string | null {
    return this.emails.has(email.value) ? this.code : null;
  }
}
