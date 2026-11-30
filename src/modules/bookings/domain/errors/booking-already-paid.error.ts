import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class BookingAlreadyPaidError extends DomainError {
  readonly code = 'BOOKING_ALREADY_PAID';
  readonly kind = ErrorKind.Conflict;

  constructor() {
    super('This booking is already paid');
  }
}
