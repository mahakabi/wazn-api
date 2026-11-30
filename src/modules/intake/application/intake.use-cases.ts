import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../common/domain/clock';
import { riyadhDayKey } from '../../../common/domain/riyadh-day';
import { PlanNotFoundError } from '../../bookings/domain/errors/plan-not-found.error';
import {
  type CouponKind,
  isValidCouponCode,
  MAX_PERCENT,
  normalizeCouponCode,
} from '../../coupons/domain/coupon';
import {
  CouponCodeTakenError,
  CouponTermsInvalidError,
  OfferInvalidError,
} from '../../gym-portal/domain/errors/business.errors';
import { MAX_IMAGE_BYTES, sniffMediaType } from '../../gym-portal/domain/media-file';
import { GymNotFoundError } from '../../gyms/domain/errors/gym-not-found.error';
import { offerProblem } from '../../offers/domain/offer';
import {
  AiNotConfiguredError,
  IntakeEmptyError,
  IntakeImageInvalidError,
  SourceUnreachableError,
} from '../domain/intake.errors';
import { INTAKE_STORE, type IntakeStore } from '../domain/ports/intake-store';
import {
  type ImageType,
  OFFER_EXTRACTOR,
  type OfferExtractor,
} from '../domain/ports/offer-extractor';
import { PAGE_READER, type PageReader } from '../domain/ports/page-reader';
import { parseSourceUrl } from '../domain/safe-url';
import { buildSuggestions, type GymPlan, type Suggestions } from '../domain/suggestions';

export const MAX_PASTED_CHARS = 8000;

export type OfferSource =
  'instagram' | 'snapchat' | 'tiktok' | 'x' | 'website' | 'screenshot' | 'text';

export const OFFER_SOURCES: readonly OfferSource[] = [
  'instagram',
  'snapchat',
  'tiktok',
  'x',
  'website',
  'screenshot',
  'text',
];

/** Where the offer was seen, for the review queue ("AI · instagram"). */
export function sourceOf(url: URL | null, hasImage: boolean): OfferSource {
  if (url === null) return hasImage ? 'screenshot' : 'text';
  const host = url.hostname.replace(/^www\./, '');
  if (host === 'instagram.com' || host.endsWith('.instagram.com')) return 'instagram';
  if (host.endsWith('snapchat.com')) return 'snapchat';
  if (host.endsWith('tiktok.com')) return 'tiktok';
  if (host === 'x.com' || host === 'twitter.com') return 'x';
  return 'website';
}

export interface IntakeRequest {
  readonly gymId: string;
  readonly text: string | null;
  readonly url: string | null;
  readonly image: { readonly bytes: Uint8Array; readonly size: number } | null;
}

export interface IntakeResult extends Suggestions {
  readonly gymId: string;
  readonly gymName: string;
  readonly source: OfferSource;
  readonly plans: readonly GymPlan[];
}

export interface QueueOfferInput {
  readonly planId: string;
  readonly title: string;
  readonly price: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
  readonly source: OfferSource;
  readonly confidence: 'high' | 'low';
}

export interface AddCouponInput {
  readonly gymId: string;
  readonly code: string;
  readonly kind: CouponKind;
  readonly value: number;
  readonly startsAt: Date;
  readonly endsAt: Date;
}

function imageOf(image: IntakeRequest['image']): { type: ImageType; bytes: Uint8Array } | null {
  if (image === null || image.size === 0) return null;
  const type = sniffMediaType(image.bytes);
  if (type === null || type === 'video/mp4' || image.size > MAX_IMAGE_BYTES) {
    throw new IntakeImageInvalidError();
  }
  return { type, bytes: image.bytes };
}

/**
 * AI intake: an admin gives a gym's post (text, link or screenshot); an LLM reads the offers
 * and discount codes in it; Wazn checks them against the gym's plans and rules. Nothing goes
 * live from here — offers join the review queue, coupons are added paused for the gym.
 */
@Injectable()
export class IntakeService {
  constructor(
    @Inject(INTAKE_STORE) private readonly store: IntakeStore,
    @Inject(OFFER_EXTRACTOR) private readonly extractor: OfferExtractor,
    @Inject(PAGE_READER) private readonly pages: PageReader,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async extract(request: IntakeRequest): Promise<IntakeResult> {
    const pasted = request.text?.trim().slice(0, MAX_PASTED_CHARS) ?? '';
    const rawUrl = request.url?.trim() ?? '';
    const image = imageOf(request.image);
    if (pasted === '' && rawUrl === '' && image === null) throw new IntakeEmptyError();

    const gym = await this.store.gym(request.gymId);
    if (gym === null) throw new GymNotFoundError(request.gymId);
    if (!this.extractor.enabled) throw new AiNotConfiguredError();

    let url: URL | null = null;
    let pageText = '';
    if (rawUrl !== '') {
      url = parseSourceUrl(rawUrl);
      if (url === null) throw new SourceUnreachableError('BAD_URL');
      pageText = await this.pages.read(url);
    }
    const text = [pasted, pageText].filter((part) => part !== '').join('\n\n---\n\n');

    const now = this.clock.now();
    const extraction = await this.extractor.extract({
      gymName: gym.nameEn === gym.nameAr ? gym.nameEn : `${gym.nameEn} (${gym.nameAr})`,
      plans: gym.plans,
      today: riyadhDayKey(now),
      text: text === '' ? null : text,
      image,
    });
    return {
      gymId: gym.gymId,
      gymName: gym.nameEn,
      source: sourceOf(url, image !== null),
      plans: gym.plans,
      ...buildSuggestions(extraction, gym.plans, now),
    };
  }

  /**
   * Sends a reviewed suggestion to the offer queue (PENDING_REVIEW). "Was" is always the
   * plan's real price, never the post's, so the discount members see is honest.
   */
  async queueOffer(input: QueueOfferInput): Promise<{ offerId: string }> {
    const plan = await this.store.plan(input.planId);
    if (plan === null) throw new PlanNotFoundError(input.planId);
    const problem = offerProblem(input, plan.price, this.clock.now());
    if (problem !== null) throw new OfferInvalidError(problem);
    const offerId = await this.store.queueOffer({
      planId: plan.planId,
      title: input.title.trim(),
      price: input.price,
      wasPrice: plan.price,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      source: `ai:${input.source}`,
      confidence: input.confidence,
    });
    return { offerId };
  }

  /**
   * Coupons cost the gym, so Wazn never switches one on for them: it's added paused and the
   * owner turns it on from the portal if they want it on Wazn too.
   */
  async addCoupon(input: AddCouponInput): Promise<{ couponId: string }> {
    const code = normalizeCouponCode(input.code);
    if (!isValidCouponCode(code)) throw new CouponTermsInvalidError('CODE_FORMAT');
    if (input.kind === 'PERCENT' && (input.value < 1 || input.value > MAX_PERCENT)) {
      throw new CouponTermsInvalidError('PERCENT_RANGE');
    }
    if (input.endsAt.getTime() <= input.startsAt.getTime()) {
      throw new CouponTermsInvalidError('ENDS_BEFORE_START');
    }
    if ((await this.store.gym(input.gymId)) === null) throw new GymNotFoundError(input.gymId);
    const couponId = await this.store.addPausedCoupon({ ...input, code });
    if (couponId === null) throw new CouponCodeTakenError();
    return { couponId };
  }
}
