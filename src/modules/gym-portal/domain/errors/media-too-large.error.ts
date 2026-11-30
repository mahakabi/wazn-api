import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class MediaTooLargeError extends DomainError {
  readonly code = 'MEDIA_TOO_LARGE';
  readonly kind = ErrorKind.Validation;

  constructor(maxBytes: number) {
    super('This file is too large', { maxBytes });
  }
}
