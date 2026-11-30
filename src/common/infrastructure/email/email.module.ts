import { Global, Module } from '@nestjs/common';
import { AppConfigService } from '../../../config/app-config.service';
import { EMAIL_SENDER, type EmailSender } from '../../domain/email-sender';
import { BrevoEmailSender } from './brevo-email.sender';
import { SmtpEmailSender } from './smtp-email.sender';

/** Brevo's HTTPS API when BREVO_API_KEY is set (hosts that block SMTP); SMTP otherwise. */
@Global()
@Module({
  providers: [
    {
      provide: EMAIL_SENDER,
      inject: [AppConfigService],
      useFactory: (config: AppConfigService): EmailSender =>
        config.get('BREVO_API_KEY') ? new BrevoEmailSender(config) : new SmtpEmailSender(config),
    },
  ],
  exports: [EMAIL_SENDER],
})
export class EmailModule {}
