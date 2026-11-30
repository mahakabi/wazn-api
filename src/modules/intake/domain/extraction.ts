import { z } from 'zod';

export type Confidence = 'high' | 'low';

/** One offer as the model read it from a post, before Wazn's rules are applied. */
export interface FoundOffer {
  readonly title: string;
  /** Membership length the offer is for; null when the post doesn't say. */
  readonly months: number | null;
  /** District or branch name as written in the post, if any. */
  readonly branch: string | null;
  readonly price: number;
  readonly wasPrice: number | null;
  /** `YYYY-MM-DD`, Riyadh calendar. */
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  /** The words in the source that show this offer, so a reviewer can check it. */
  readonly evidence: string;
  readonly confidence: Confidence;
}

export interface FoundCoupon {
  readonly code: string;
  readonly kind: 'PERCENT' | 'AMOUNT';
  readonly value: number;
  readonly startsOn: string | null;
  readonly endsOn: string | null;
  readonly evidence: string;
  readonly confidence: Confidence;
}

export interface Extraction {
  readonly offers: readonly FoundOffer[];
  readonly coupons: readonly FoundCoupon[];
  /** Anything the reviewer should know (e.g. "price shown only in the image"). */
  readonly notes: string | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const day = z
  .string()
  .regex(DAY)
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)))
  .nullable()
  .catch(null);
const confidence = z.enum(['high', 'low']).catch('low');
const text = (max: number) => z.string().trim().min(1).max(max);
const money = z.number().int().positive().max(100_000);

const offerSchema = z.object({
  title: text(120),
  months: z.number().int().min(1).max(24).nullable().catch(null),
  branch: z.string().trim().max(80).nullable().catch(null),
  price: money,
  wasPrice: money.nullable().catch(null),
  startsOn: day,
  endsOn: day,
  evidence: text(400),
  confidence,
});

const couponSchema = z.object({
  code: text(40),
  kind: z.enum(['PERCENT', 'AMOUNT']),
  value: money,
  startsOn: day,
  endsOn: day,
  evidence: text(400),
  confidence,
});

const MAX_ITEMS = 20;

/** Collects the items of [list] that match [schema]; bad items are dropped, not fatal. */
function valid<T>(list: unknown, schema: z.ZodType<T>): T[] {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_ITEMS).flatMap((item: unknown) => {
    const parsed = schema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * The model's answer, checked. The model is untrusted input like any other: wrong types or
 * nonsense values drop that item instead of reaching the database.
 */
export function parseExtraction(raw: unknown): Extraction {
  const body = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const notes =
    typeof body.notes === 'string' && body.notes.trim() !== '' ? body.notes.trim() : null;
  return {
    offers: valid(body.offers, offerSchema),
    coupons: valid(body.coupons, couponSchema),
    notes: notes === null ? null : notes.slice(0, 400),
  };
}
