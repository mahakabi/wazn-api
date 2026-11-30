import { type Extraction } from '../domain/extraction';
import { type ExtractionRequest, type OfferExtractor } from '../domain/ports/offer-extractor';

/** Test double: returns a fixed answer and records what it was asked. */
export class ScriptedOfferExtractor implements OfferExtractor {
  readonly requests: ExtractionRequest[] = [];
  enabled = true;

  constructor(public answer: Extraction = { offers: [], coupons: [], notes: null }) {}

  extract(request: ExtractionRequest): Promise<Extraction> {
    this.requests.push(request);
    return Promise.resolve(this.answer);
  }
}
