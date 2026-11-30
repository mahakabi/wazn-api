const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decode(text: string): string {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      return String.fromCodePoint(parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) return String.fromCodePoint(parseInt(entity.slice(1), 10));
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function meta(html: string, name: string): string | null {
  const pattern = new RegExp(
    `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']`,
    'i',
  );
  const reversed = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
    'i',
  );
  const found = pattern.exec(html)?.[1] ?? reversed.exec(html)?.[1];
  return found === undefined || found.trim() === '' ? null : decode(found.trim());
}

/**
 * Readable text of a page: its title and share description first (that's where Instagram and
 * most shops put the caption), then the visible body text. Scripts, styles and tags go.
 */
export function htmlToText(html: string, maxChars: number): string {
  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
  const head = [
    meta(html, 'og:title') ?? (title === undefined ? null : decode(title.trim())),
    meta(html, 'og:description') ?? meta(html, 'description'),
  ].filter((part): part is string => part !== null && part !== '');

  const body = decode(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v\r]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

  return [...head, body]
    .filter((part) => part !== '')
    .join('\n\n')
    .slice(0, maxChars);
}
