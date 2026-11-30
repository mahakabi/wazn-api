import { DomainError } from '../../../common/domain/domain-error';
import { ErrorKind } from '../../../common/domain/error-kind';

export class IntakeEmptyError extends DomainError {
  readonly code = 'INTAKE_EMPTY';
  readonly kind = ErrorKind.Validation;
  constructor() {
    super('Paste the post text, a link, or a screenshot');
  }
}

export class IntakeImageInvalidError extends DomainError {
  readonly code = 'INTAKE_IMAGE_INVALID';
  readonly kind = ErrorKind.Validation;
  constructor() {
    super('Screenshots must be JPEG, PNG or WebP, up to 5 MB');
  }
}

export class SourceUnreachableError extends DomainError {
  readonly code = 'SOURCE_UNREACHABLE';
  readonly kind = ErrorKind.BusinessRule;
  constructor(reason: 'BAD_URL' | 'PRIVATE_ADDRESS' | 'FETCH_FAILED' | 'NO_TEXT') {
    super('That link could not be read. Paste the post text or a screenshot instead', {
      reason,
    });
  }
}

export class AiNotConfiguredError extends DomainError {
  readonly code = 'AI_NOT_CONFIGURED';
  readonly kind = ErrorKind.BusinessRule;
  constructor() {
    super('Set LLM_API_KEY on the API to read offers automatically');
  }
}

export class AiExtractionFailedError extends DomainError {
  readonly code = 'AI_EXTRACTION_FAILED';
  readonly kind = ErrorKind.BusinessRule;
  constructor() {
    super('The AI could not read this source. Try again or paste the text');
  }
}
