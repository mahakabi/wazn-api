import { type Extraction } from '../extraction';
import { type GymPlan } from '../suggestions';

export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ExtractionRequest {
  readonly gymName: string;
  readonly plans: readonly GymPlan[];
  /** `YYYY-MM-DD` in Riyadh, so "until Friday" can become a date. */
  readonly today: string;
  /** Post caption / page text. Untrusted. */
  readonly text: string | null;
  readonly image: { readonly type: ImageType; readonly bytes: Uint8Array } | null;
}

/** Reads offers and discount codes out of a gym's post. Implemented by an LLM. */
export interface OfferExtractor {
  /** False when no model is configured; the endpoint then says so instead of failing. */
  readonly enabled: boolean;
  /** Throws AiExtractionFailedError when the model can't be reached or answers nonsense. */
  extract(request: ExtractionRequest): Promise<Extraction>;
}

export const OFFER_EXTRACTOR = Symbol('OFFER_EXTRACTOR');
