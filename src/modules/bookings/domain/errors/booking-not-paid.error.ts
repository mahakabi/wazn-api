import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class BookingNotPaidError extends DomainError {
  readonly code = 'BOOKING_NOT_PAID';
  readonly kind = ErrorKind.BusinessRule;

  constructor() {
    super('This booking has not been paid');
  }
}
