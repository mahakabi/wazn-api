import { kindOf, sniffMediaType } from './media-file';

const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values);
const ascii = (text: string): number[] => Array.from(text, (char) => char.charCodeAt(0));

describe('sniffMediaType', () => {
  it('recognises JPEG, PNG, WebP and MP4 by their signatures', () => {
    expect(sniffMediaType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffMediaType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe('image/png');
    expect(sniffMediaType(bytes(...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP')))).toBe(
      'image/webp',
    );
    expect(sniffMediaType(bytes(0, 0, 0, 0x18, ...ascii('ftypmp42')))).toBe('video/mp4');
  });

  it('rejects anything else, whatever its name or Content-Type', () => {
    expect(sniffMediaType(bytes(...ascii('<script>')))).toBeNull();
    expect(sniffMediaType(bytes())).toBeNull();
  });

  it('maps types to kinds', () => {
    expect(kindOf('video/mp4')).toBe('VIDEO');
    expect(kindOf('image/png')).toBe('IMAGE');
  });
});
