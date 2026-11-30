/** A real place on the map (Google Places), used for exact branch locations and photos. */
export interface PlaceMatch {
  readonly placeId: string;
  readonly name: string;
  readonly address: string | null;
  readonly district: string | null;
  readonly lat: number;
  readonly lng: number;
  readonly website: string | null;
}

/** A licensed place photo. It must be shown with its attribution. */
export interface PlacePhoto {
  readonly url: string;
  readonly attribution: string;
  readonly attributionUrl: string | null;
}

export interface PlaceFinder {
  /** False when no Google key is configured. */
  readonly enabled: boolean;
  find(query: string): Promise<PlaceMatch | null>;
  photos(placeId: string, max: number): Promise<PlacePhoto[]>;
}

export const PLACE_FINDER = Symbol('PLACE_FINDER');
