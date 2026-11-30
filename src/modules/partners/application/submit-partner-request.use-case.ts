import { Inject, Injectable } from '@nestjs/common';
import { PhoneNumber } from '../../../common/domain/phone-number';
import {
  type NewPartnerRequest,
  PARTNER_REQUEST_REPOSITORY,
  type PartnerRequestRepository,
} from '../domain/partner-request';

/** "Partner with Wazn" from the website. Lands in the admin queue as NEW. */
@Injectable()
export class SubmitPartnerRequestUseCase {
  constructor(
    @Inject(PARTNER_REQUEST_REPOSITORY) private readonly requests: PartnerRequestRepository,
  ) {}

  async execute(input: NewPartnerRequest): Promise<string> {
    const message = input.message?.trim() ?? '';
    return this.requests.create({
      gymName: input.gymName.trim(),
      contactName: input.contactName.trim(),
      email: input.email.trim().toLowerCase(),
      // Throws INVALID_PHONE for anything but a Saudi mobile.
      phone: PhoneNumber.parse(input.phone).value,
      city: input.city.trim(),
      branchCount: input.branchCount,
      message: message === '' ? null : message,
    });
  }
}
