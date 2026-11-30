const HALALAS_PER_SAR = 100;

/** "59.9" / "59.90" / "60" → 5990. Exact: no floating point for money. */
export function toHalalas(amount: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim());
  if (match === null) throw new Error(`Not a SAR amount: ${amount}`);
  const whole = Number(match[1]);
  const fraction = Number((match[2] ?? '').padEnd(2, '0'));
  return whole * HALALAS_PER_SAR + fraction;
}

/** 5990 → "59.90". */
export function fromHalalas(halalas: number): string {
  const sign = halalas < 0 ? '-' : '';
  const absolute = Math.abs(halalas);
  const whole = Math.floor(absolute / HALALAS_PER_SAR);
  const fraction = String(absolute % HALALAS_PER_SAR).padStart(2, '0');
  return `${sign}${whole}.${fraction}`;
}
