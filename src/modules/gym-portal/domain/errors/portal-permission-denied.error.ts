import { DomainError } from '../../../../common/domain/domain-error';
import { ErrorKind } from '../../../../common/domain/error-kind';

export class PortalPermissionDeniedError extends DomainError {
  readonly code = 'PORTAL_PERMISSION_DENIED';
  readonly kind = ErrorKind.Forbidden;

  constructor() {
    super("Your role can't do this");
  }
}
