import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';
import { type CouponProblem } from '../coupon';

/** details.reason: NOT_FOUND | INACTIVE | NOT_STARTED | EXPIRED | EXHAUSTED */
export class CouponInvalidError extends DomainError {
  readonly code = 'COUPON_INVALID';
  readonly kind = ErrorKind.BusinessRule;

  constructor(reason: CouponProblem) {
    super('This coupon cannot be used', { reason });
  }
}
