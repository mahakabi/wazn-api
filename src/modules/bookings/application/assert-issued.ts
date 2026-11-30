import { type BookingStatus } from '../domain/booking-status';
import { BookingAlreadyConfirmedError } from '../domain/errors/booking-already-confirmed.error';
import { BookingCancelledError } from '../domain/errors/booking-cancelled.error';
import { BookingExpiredError } from '../domain/errors/booking-expired.error';
import { BookingNotPaidError } from '../domain/errors/booking-not-paid.error';

/** Business rule #3: only paid (ISSUED) bookings are confirmed at the desk. */
export function assertIssued(status: BookingStatus): void {
  switch (status) {
    case 'ISSUED':
      return;
    case 'PENDING_PAYMENT':
      throw new BookingNotPaidError();
    default:
      assertNotClosed(status);
  }
}

/** Cancel works before and after payment, but not once the booking is closed. */
export function assertOpen(status: BookingStatus): void {
  if (status === 'ISSUED' || status === 'PENDING_PAYMENT') return;
  assertNotClosed(status);
}

function assertNotClosed(status: BookingStatus): void {
  switch (status) {
    case 'CONFIRMED':
      throw new BookingAlreadyConfirmedError();
    case 'EXPIRED':
      throw new BookingExpiredError();
    case 'CANCELLED':
      throw new BookingCancelledError();
    default:
      return;
  }
}
