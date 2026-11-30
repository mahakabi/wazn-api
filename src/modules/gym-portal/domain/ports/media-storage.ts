import { type MediaType } from '../media-file';

/** Where uploaded media lives: local disk in development, object storage + CDN later. */
export interface MediaStorage {
  /** Stores the bytes and returns the URL clients use (may be relative to the API host). */
  save(gymId: string, bytes: Uint8Array, type: MediaType): Promise<string>;
  /** Removes a file this storage saved; ignores anything else (e.g. seed media). */
  remove(url: string): Promise<void>;
}

export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE');
