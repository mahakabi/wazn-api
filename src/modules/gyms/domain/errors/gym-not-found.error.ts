import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class GymNotFoundError extends DomainError {
  readonly code = 'GYM_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;

  constructor(gymId: string) {
    super('Gym not found', { gymId });
  }
}
