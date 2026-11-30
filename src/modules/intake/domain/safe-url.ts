import { isIP } from 'node:net';

/**
 * Only public addresses may be fetched for a pasted link. Without this an admin link like
 * http://169.254.169.254/ or http://localhost:6379 would make the server read its own
 * private network (SSRF).
 */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return isPublicIpv4(address);
  if (version === 6) return isPublicIpv6(address.toLowerCase());
  return false;
}

function isPublicIpv4(address: string): boolean {
  const [a = 0, b = 0] = address.split('.').map(Number);
  if (a === 0 || a === 10 || a === 127) return false; // this-network, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return false; // carrier-grade NAT
  if (a === 169 && b === 254) return false; // link-local (cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 192 && b === 0) return false; // IETF protocol assignments
  if (a === 198 && (b === 18 || b === 19)) return false; // benchmarking
  if (a >= 224) return false; // multicast, reserved, broadcast
  return true;
}

function isPublicIpv6(address: string): boolean {
  if (address === '::' || address === '::1') return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(address);
  if (mapped?.[1] !== undefined) return isPublicIpv4(mapped[1]);
  if (address.startsWith('fc') || address.startsWith('fd')) return false; // unique local
  if (/^fe[89ab]/.test(address)) return false; // link-local
  if (address.startsWith('ff')) return false; // multicast
  return true;
}

/** http(s) only, no credentials in the URL, default or standard ports only. */
export function parseSourceUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username !== '' || url.password !== '') return null;
  if (url.port !== '' && url.port !== '80' && url.port !== '443') return null;
  return url;
}
