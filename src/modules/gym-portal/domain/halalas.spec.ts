import { fromHalalas, toHalalas } from './halalas';

describe('halalas', () => {
  it('parses SAR decimals exactly', () => {
    expect(toHalalas('59.9')).toBe(5990);
    expect(toHalalas('59.90')).toBe(5990);
    expect(toHalalas('60')).toBe(6000);
    expect(toHalalas('0.07')).toBe(7);
  });

  it('formats back with two decimals', () => {
    expect(fromHalalas(5990)).toBe('59.90');
    expect(fromHalalas(7)).toBe('0.07');
    expect(fromHalalas(-150)).toBe('-1.50');
  });

  it('rejects non-amounts', () => {
    expect(() => toHalalas('1.234')).toThrow();
    expect(() => toHalalas('abc')).toThrow();
  });
});
