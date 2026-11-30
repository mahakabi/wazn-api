import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';
import { type OfferProblem } from '../../../offers/domain/offer';

export class OfferNotFoundError extends DomainError {
  readonly code = 'OFFER_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Offer not found');
  }
}

export class CouponNotFoundError extends DomainError {
  readonly code = 'COUPON_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Coupon not found');
  }
}

export class StaffNotFoundError extends DomainError {
  readonly code = 'STAFF_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Staff member not found');
  }
}

export class InvoiceNotFoundError extends DomainError {
  readonly code = 'INVOICE_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Invoice not found');
  }
}

/** details.reason: PRICE_NOT_LOWER | ENDS_BEFORE_START | ALREADY_ENDED | TOO_LONG | OVERLAPS_LIVE_OFFER */
export class OfferInvalidError extends DomainError {
  readonly code = 'OFFER_INVALID';
  readonly kind = ErrorKind.BusinessRule;
  constructor(reason: OfferProblem) {
    super('This offer cannot be published', { reason });
  }
}

export class PlanExistsError extends DomainError {
  readonly code = 'PLAN_EXISTS';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This branch already has a plan of that length');
  }
}

export class CouponCodeTakenError extends DomainError {
  readonly code = 'COUPON_CODE_TAKEN';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This gym already has a coupon with that code');
  }
}

/** details.reason: CODE_FORMAT | PERCENT_RANGE | ENDS_BEFORE_START */
export class CouponTermsInvalidError extends DomainError {
  readonly code = 'COUPON_TERMS_INVALID';
  readonly kind = ErrorKind.Validation;
  constructor(reason: 'CODE_FORMAT' | 'PERCENT_RANGE' | 'ENDS_BEFORE_START') {
    super('The coupon terms are not valid', { reason });
  }
}

/** The email belongs to a member, an admin, or staff of another gym. */
export class EmailInUseError extends DomainError {
  readonly code = 'EMAIL_IN_USE';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This email is already used by another Wazn account');
  }
}

export class StaffExistsError extends DomainError {
  readonly code = 'STAFF_EXISTS';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This person is already on your team');
  }
}

/** A gym always keeps one owner, and nobody removes or demotes themselves. */
export class StaffChangeNotAllowedError extends DomainError {
  readonly code = 'STAFF_CHANGE_NOT_ALLOWED';
  readonly kind = ErrorKind.BusinessRule;
  constructor(reason: 'LAST_OWNER' | 'SELF') {
    super('This team change is not allowed', { reason });
  }
}
