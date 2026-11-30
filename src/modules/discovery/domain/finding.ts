import { z } from 'zod';

export type Confidence = 'high' | 'low';
export type FindingKind = 'OFFER' | 'PRICE' | 'COUPON';
export type FindingGender = 'WOMEN' | 'MEN' | 'MIXED';

/** One fact the model found on a public page, before Wazn matches or checks it. */
export interface Finding {
  readonly kind: FindingKind;
  readonly gymName: string;
  readonly gymNameAr: string | null;
  readonly city: string;
  readonly district: string | null;
  readonly gender: FindingGender | null;
  readonly website: string | null;
  readonly months: number | null;
  readonly price: number | null;
  readonly wasPrice: number | null;
  readonly title: string | null;
  readonly code: string | null;
  readonly couponKind: 'PERCENT' | 'AMOUNT' | null;
  readonly couponValue: number | null;
  /** `YYYY-MM-DD` */
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly sourceUrl: string;
  readonly evidence: string;
  readonly confidence: Confidence;
}

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)))
  .nullable()
  .catch(null);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .catch(null)
    .transform((value) => (value === '' ? null : value));
const money = z.number().int().positive().max(100_000);
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value));

const findingSchema = z
  .object({
    kind: z.enum(['OFFER', 'PRICE', 'COUPON']),
    gymName: z.string().trim().min(2).max(80),
    gymNameAr: optionalText(80),
    city: z.string().trim().min(2).max(40),
    district: optionalText(60),
    gender: z.enum(['WOMEN', 'MEN', 'MIXED']).nullable().catch(null),
    website: httpUrl.nullable().catch(null),
    months: z.number().int().min(1).max(24).nullable().catch(null),
    price: money.nullable().catch(null),
    wasPrice: money.nullable().catch(null),
    title: optionalText(80),
    code: optionalText(40),
    couponKind: z.enum(['PERCENT', 'AMOUNT']).nullable().catch(null),
    couponValue: money.nullable().catch(null),
    startsOn: day,
    endsOn: day,
    sourceUrl: httpUrl,
    evidence: z.string().trim().min(3).max(400),
    confidence: z.enum(['high', 'low']).catch('low'),
  })
  // A finding must carry what its kind is about.
  .refine((f) => f.kind !== 'COUPON' || (f.code !== null && f.couponValue !== null))
  .refine((f) => f.kind === 'COUPON' || (f.price !== null && f.months !== null));

const MAX_FINDINGS = 40;

/** Model output, checked. Bad items are dropped, not fatal: the model is untrusted input. */
export function parseFindings(raw: unknown): Finding[] {
  const list = (raw as { findings?: unknown } | null)?.findings;
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_FINDINGS).flatMap((item: unknown) => {
    const parsed = findingSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}
