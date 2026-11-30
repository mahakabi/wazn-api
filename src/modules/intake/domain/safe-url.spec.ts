import { isPublicAddress, parseSourceUrl } from './safe-url';

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '157.240.1.35', '2a03:2880:f003::1'])('allows %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true);
  });

  it.each([
    '127.0.0.1',
    '10.0.0.5',
    '172.20.1.1',
    '192.168.1.10',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    'localhost',
  ])('blocks %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false);
  });
});

describe('parseSourceUrl', () => {
  it('accepts normal web links', () => {
    expect(parseSourceUrl(' https://www.instagram.com/p/abc/ ')?.hostname).toBe(
      'www.instagram.com',
    );
  });

  it.each(['file:///etc/passwd', 'ftp://x.com', 'https://a:b@x.com', 'http://x.com:6379', 'nope'])(
    'refuses %s',
    (raw) => {
      expect(parseSourceUrl(raw)).toBeNull();
    },
  );
});
