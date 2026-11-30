import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class PortalPostNotFoundError extends DomainError {
  readonly code = 'POST_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;

  constructor() {
    super('Post not found');
  }
}
