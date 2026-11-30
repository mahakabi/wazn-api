export interface NewPartnerRequest {
  readonly gymName: string;
  readonly contactName: string;
  readonly email: string;
  /** E.164 (+9665XXXXXXXX). */
  readonly phone: string;
  readonly city: string;
  readonly branchCount: number;
  readonly message: string | null;
}

export interface PartnerRequestRepository {
  /** Returns the new request's id. */
  create(request: NewPartnerRequest): Promise<string>;
}

export const PARTNER_REQUEST_REPOSITORY = Symbol('PARTNER_REQUEST_REPOSITORY');
