import { DomainError } from '../../../common/domain/domain-error';
import { ErrorKind } from '../../../common/domain/error-kind';

export class DiscoveryNotFoundError extends DomainError {
  readonly code = 'DISCOVERY_NOT_FOUND';
  readonly kind = ErrorKind.NotFound;
  constructor() {
    super('Discovery not found');
  }
}

export class DiscoveryClosedError extends DomainError {
  readonly code = 'DISCOVERY_CLOSED';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('This item was already reviewed');
  }
}

/** details.reason: what's missing before it can go live (NO_PLAN, NO_END_DATE, …). */
export class DiscoveryIncompleteError extends DomainError {
  readonly code = 'DISCOVERY_INCOMPLETE';
  readonly kind = ErrorKind.BusinessRule;
  constructor(reason: string) {
    super('Fill in what is missing before approving', { reason });
  }
}

export class DiscoveryRunningError extends DomainError {
  readonly code = 'DISCOVERY_RUNNING';
  readonly kind = ErrorKind.Conflict;
  constructor() {
    super('A search is already running');
  }
}

export class PlacesNotConfiguredError extends DomainError {
  readonly code = 'PLACES_NOT_CONFIGURED';
  readonly kind = ErrorKind.BusinessRule;
  constructor() {
    super('Set GOOGLE_MAPS_KEY on the API to use Google Maps places and photos');
  }
}
