export type MediaKind = 'IMAGE' | 'VIDEO';

export type MediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'video/mp4';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

export const MEDIA_EXTENSIONS: Readonly<Record<MediaType, string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
};

/** An uploaded file as the domain sees it (no framework types). */
export interface MediaFile {
  readonly bytes: Uint8Array;
  readonly size: number;
}

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  return signature.every((value, index) => bytes[offset + index] === value);
}

const ASCII = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

/**
 * The real type from the file's first bytes. The client's Content-Type is not trusted:
 * a renamed file or a script with an image extension is rejected here.
 */
export function sniffMediaType(bytes: Uint8Array): MediaType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
  if (startsWith(bytes, ASCII('RIFF')) && startsWith(bytes, ASCII('WEBP'), 8)) {
    return 'image/webp';
  }
  if (startsWith(bytes, ASCII('ftyp'), 4)) return 'video/mp4';
  return null;
}

export function kindOf(type: MediaType): MediaKind {
  return type === 'video/mp4' ? 'VIDEO' : 'IMAGE';
}

export function maxBytesFor(kind: MediaKind): number {
  return kind === 'VIDEO' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
}
