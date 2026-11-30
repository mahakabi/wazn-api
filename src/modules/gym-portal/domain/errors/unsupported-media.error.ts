import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class UnsupportedMediaError extends DomainError {
  readonly code = 'UNSUPPORTED_MEDIA';
  readonly kind = ErrorKind.Validation;

  constructor() {
    super('Upload a JPEG, PNG or WebP image, or an MP4 video');
  }
}
