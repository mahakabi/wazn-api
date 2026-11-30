import { DomainError } from '../../../common/domain/domain-error';
import { ErrorKind } from '../../../common/domain/error-kind';

export class PartnerRequestNotFoundError extends DomainError {
  readonly code = 'PARTNER_REQUEST_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Partner request not found');
  }
}

export class PartnerRequestClosedError extends DomainError {
  readonly code = 'PARTNER_REQUEST_CLOSED';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This request was already approved or rejected');
  }
}

export class OfferNotPendingError extends DomainError {
  readonly code = 'OFFER_NOT_PENDING';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('Only offers waiting for review can be approved or rejected');
  }
}

export class ReportNotFoundError extends DomainError {
  readonly code = 'REPORT_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Report not found');
  }
}

/** details.field names the bad value. */
export class InvalidAdminValueError extends DomainError {
  readonly code = 'INVALID_VALUE';
  readonly kind = ErrorKind.Validation;
  constructor(field: string) {
    super('A value is not valid', { field });
  }
}

/** Statements are run for a month that has started. */
export class PeriodNotStartedError extends DomainError {
  readonly code = 'PERIOD_NOT_STARTED';
  readonly kind = ErrorKind.BusinessRule;
  constructor() {
    super('That month has not started yet');
  }
}
