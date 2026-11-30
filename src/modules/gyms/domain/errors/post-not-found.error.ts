import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class PostNotFoundError extends DomainError {
  readonly code = 'POST_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;

  constructor(postId: string) {
    super('Post not found', { postId });
  }
}
