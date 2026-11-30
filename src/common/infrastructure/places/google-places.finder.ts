import { Inject, Injectable, Logger } from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfigService } from '../../../config/app-config.service';
import { type PlaceFinder, type PlaceMatch, type PlacePhoto } from '../../domain/place-finder';
import { REDIS_CLIENT } from '../redis/redis-client';

const BASE = 'https://places.googleapis.com/v1';
const TIMEOUT_MS = 8000;
/** Photo links from Google expire; a few hours is safe and saves calls. */
const PHOTO_CACHE_SECONDS = 6 * 60 * 60;
const PHOTO_WIDTH = 1200;

interface ApiPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  websiteUri?: string;
  addressComponents?: { longText?: string; types?: string[] }[];
  photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
}

function district(place: ApiPlace): string | null {
  const component = place.addressComponents?.find((part) =>
    (part.types ?? []).some((type) => type === 'sublocality_level_1' || type === 'neighborhood'),
  );
  return component?.longText ?? null;
}

/** Google Places API (New): text search for a gym branch, and its licensed photos. */
@Injectable()
export class GooglePlacesFinder implements PlaceFinder {
  private readonly logger = new Logger(GooglePlacesFinder.name);
  private readonly key: string;

  constructor(
    config: AppConfigService,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {
    this.key = config.get('GOOGLE_MAPS_KEY');
  }

  get enabled(): boolean {
    return this.key !== '';
  }

  async find(query: string): Promise<PlaceMatch | null> {
    if (!this.enabled) return null;
    const body = await this.call<{ places?: ApiPlace[] }>(`${BASE}/places:searchText`, {
      method: 'POST',
      headers: {
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.addressComponents',
      },
      body: JSON.stringify({
        textQuery: query,
        languageCode: 'en',
        regionCode: 'SA',
        maxResultCount: 1,
      }),
    });
    const place = body?.places?.[0];
    const lat = place?.location?.latitude;
    const lng = place?.location?.longitude;
    if (place?.id === undefined || lat === undefined || lng === undefined) return null;
    return {
      placeId: place.id,
      name: place.displayName?.text ?? query,
      address: place.formattedAddress ?? null,
      district: district(place),
      lat,
      lng,
      website: place.websiteUri ?? null,
    };
  }

  async photos(placeId: string, max: number): Promise<PlacePhoto[]> {
    if (!this.enabled) return [];
    const cacheKey = `places:photos:${placeId}:${max}`;
    const cached = await this.redis.get(cacheKey).catch(() => null);
    if (cached !== null) return JSON.parse(cached) as PlacePhoto[];

    const details = await this.call<ApiPlace>(`${BASE}/places/${encodeURIComponent(placeId)}`, {
      headers: { 'X-Goog-FieldMask': 'photos' },
    });
    const photos: PlacePhoto[] = [];
    for (const photo of (details?.photos ?? []).slice(0, max)) {
      if (photo.name === undefined) continue;
      const media = await this.call<{ photoUri?: string }>(
        `${BASE}/${photo.name}/media?maxWidthPx=${PHOTO_WIDTH}&skipHttpRedirect=true`,
        {},
      );
      if (media?.photoUri === undefined) continue;
      const author = photo.authorAttributions?.[0];
      photos.push({
        url: media.photoUri,
        attribution: author?.displayName ?? 'Google',
        attributionUrl: author?.uri ?? null,
      });
    }
    await this.redis
      .set(cacheKey, JSON.stringify(photos), 'EX', PHOTO_CACHE_SECONDS)
      .catch(() => 0);
    return photos;
  }

  private async call<T>(url: string, init: RequestInit): Promise<T | null> {
    try {
      const response = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          'content-type': 'application/json',
          'X-Goog-Api-Key': this.key,
          ...(init.headers as Record<string, string> | undefined),
        },
      });
      if (!response.ok) {
        this.logger.warn(`Places answered ${response.status}`);
        return null;
      }
      return (await response.json()) as T;
    } catch (error) {
      this.logger.warn(`Places request failed: ${String(error)}`);
      return null;
    }
  }
}
