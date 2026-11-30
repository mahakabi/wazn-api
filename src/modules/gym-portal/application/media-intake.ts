import { MediaTooLargeError } from '../domain/errors/media-too-large.error';
import { UnsupportedMediaError } from '../domain/errors/unsupported-media.error';
import {
  kindOf,
  type MediaFile,
  type MediaKind,
  type MediaType,
  maxBytesFor,
  sniffMediaType,
} from '../domain/media-file';

/** Checks an upload's real type (from its bytes) and size against what's allowed. */
export function acceptMedia(file: MediaFile, allowed: readonly MediaKind[]): MediaType {
  const type = sniffMediaType(file.bytes);
  if (type === null || !allowed.includes(kindOf(type))) throw new UnsupportedMediaError();
  const limit = maxBytesFor(kindOf(type));
  if (file.size > limit) throw new MediaTooLargeError(limit);
  return type;
}
