export type BookingStatus = 'PENDING_PAYMENT' | 'ISSUED' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED';

export const BOOKING_STATUSES: readonly BookingStatus[] = [
  'PENDING_PAYMENT',
  'ISSUED',
  'CONFIRMED',
  'EXPIRED',
  'CANCELLED',
];

/**
 * PENDING_PAYMENT: price held while the member pays (short window).
 * ISSUED: paid; the code is valid at the front desk until `expiresAt`.
 *
 * The expiry job runs periodically, so a booking can be past its expiry for a few minutes.
 * Every read and rule uses this instead of the stored status.
 */
export function effectiveStatus(
  booking: { readonly status: BookingStatus; readonly expiresAt: Date },
  now: Date,
): BookingStatus {
  const open = booking.status === 'ISSUED' || booking.status === 'PENDING_PAYMENT';
  return open && booking.expiresAt.getTime() <= now.getTime() ? 'EXPIRED' : booking.status;
}
