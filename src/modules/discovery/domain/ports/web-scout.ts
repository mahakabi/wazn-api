import { type Finding } from '../finding';
import { type ScoutListener } from '../scout-event';

export interface ScoutRequest {
  readonly city: string;
  /** `YYYY-MM-DD` in Riyadh. */
  readonly today: string;
  /** Gyms already on Wazn in this city, so the model can name them consistently. */
  readonly knownGyms: readonly string[];
  readonly maxSearches: number;
}

export interface ScoutResult {
  readonly findings: readonly Finding[];
  readonly searches: number;
}

/** Searches the public web for gym prices, offers and codes in one city. */
export interface WebScout {
  readonly enabled: boolean;
  /** [onEvent] receives live progress (searches, pages read) while it works. */
  scout(request: ScoutRequest, onEvent: ScoutListener): Promise<ScoutResult>;
}

export const WEB_SCOUT = Symbol('WEB_SCOUT');
