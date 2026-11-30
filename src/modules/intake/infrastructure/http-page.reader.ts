import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { type LookupFunction } from 'node:net';
import { Injectable } from '@nestjs/common';
import { htmlToText } from '../domain/html-text';
import { SourceUnreachableError } from '../domain/intake.errors';
import { type PageReader } from '../domain/ports/page-reader';
import { isPublicAddress, parseSourceUrl } from '../domain/safe-url';

const TIMEOUT_MS = 8000;
const MAX_BYTES = 1024 * 1024;
const MAX_REDIRECTS = 3;
const MAX_TEXT = 12_000;
const USER_AGENT = 'WaznBot/1.0 (+https://wazn.sa; offer review)';

class PrivateAddressError extends Error {}

/**
 * Resolves the host and refuses private addresses at connect time. Checking inside `lookup`
 * (not before the request) means a DNS answer that changes between check and connect
 * (rebinding) can't slip through.
 */
const publicOnlyLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error !== null) {
      callback(error, '', 0);
      return;
    }
    const safe = addresses.filter((entry) => isPublicAddress(entry.address));
    if (safe.length === 0 || safe.length !== addresses.length) {
      callback(new PrivateAddressError(hostname), '', 0);
      return;
    }
    if (options.all === true) {
      (callback as unknown as (err: null, list: LookupAddress[]) => void)(null, safe);
      return;
    }
    const [first] = safe;
    if (first === undefined) return;
    callback(null, first.address, first.family);
  });
};

interface Fetched {
  readonly status: number;
  readonly location: string | null;
  readonly type: string;
  readonly body: string;
}

function fetchOnce(url: URL): Promise<Fetched> {
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const req = send(
      url,
      {
        method: 'GET',
        lookup: publicOnlyLookup,
        timeout: TIMEOUT_MS,
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml,text/plain;q=0.9',
          'accept-language': 'ar,en;q=0.8',
        },
      },
      (res: IncomingMessage) => {
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('close', () => {
          resolve({
            status: res.statusCode ?? 0,
            location: typeof res.headers.location === 'string' ? res.headers.location : null,
            type: res.headers['content-type'] ?? '',
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
        res.on('error', reject);
      },
    );
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
    req.end();
  });
}

/** Reads a public page's text for the extractor. Redirects are followed and re-checked. */
@Injectable()
export class HttpPageReader implements PageReader {
  async read(start: URL): Promise<string> {
    let url = start;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      let page: Fetched;
      try {
        page = await fetchOnce(url);
      } catch (error) {
        throw new SourceUnreachableError(
          error instanceof PrivateAddressError ? 'PRIVATE_ADDRESS' : 'FETCH_FAILED',
        );
      }
      if (page.status >= 300 && page.status < 400 && page.location !== null) {
        const next = parseSourceUrl(new URL(page.location, url).toString());
        if (next === null) throw new SourceUnreachableError('BAD_URL');
        url = next;
        continue;
      }
      if (page.status < 200 || page.status >= 300) throw new SourceUnreachableError('FETCH_FAILED');
      const text = page.type.includes('html')
        ? htmlToText(page.body, MAX_TEXT)
        : page.body.trim().slice(0, MAX_TEXT);
      if (text.length < 20) throw new SourceUnreachableError('NO_TEXT');
      return text;
    }
    throw new SourceUnreachableError('FETCH_FAILED');
  }
}
