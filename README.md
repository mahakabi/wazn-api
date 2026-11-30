# wazn-api

Backend for **Wazn (وزن)** — a Saudi-wide marketplace for comparing gym membership prices.
NestJS 12 · TypeScript (strict) · PostgreSQL 16 + PostGIS · Prisma 7 · Redis (BullMQ, later).

## Requirements

- Node.js **24.9+** (Nest 12 packages are ESM-only; Jest needs Node 24.9+ to load them)
- Docker Desktop (Postgres + PostGIS, Redis)

## Setup

```bash
cp .env.example .env        # PowerShell: Copy-Item .env.example .env
npm install                 # also runs `prisma generate` (postinstall)
npm run db:up               # starts Postgres (host port 5433), Redis and Mailpit (http://localhost:8025)
npm run db:deploy           # applies prisma/migrations
npm run db:seed             # real gyms + the demo gym (idempotent); SEED_DATASET=fixtures for tests
npm run start:dev
```

Then open:

- http://localhost:3000/health → `{"status":"ok","checks":{"database":"up","redis":"up"}}`
- http://localhost:3000/docs (Swagger UI) · http://localhost:3000/docs-json (OpenAPI for client generation)

## Scripts

| Script                               | What it does                                                              |
| ------------------------------------ | ------------------------------------------------------------------------- |
| `start:dev`                          | Run with watch                                                            |
| `build` / `start:prod`               | Compile to `dist/` / run compiled                                         |
| `lint` / `lint:fix`                  | ESLint (typescript-eslint strict, type-checked) + Prettier                |
| `format` / `format:check`            | Prettier                                                                  |
| `typecheck`                          | `tsc --noEmit`                                                            |
| `test` / `test:cov`                  | Unit tests (`src/**/*.spec.ts`)                                           |
| `test:e2e`                           | E2E tests (`test/*.e2e-spec.ts`) — needs Postgres + Redis up and migrated |
| `db:up` / `db:down`                  | Docker Compose services                                                   |
| `db:migrate`                         | `prisma migrate dev` — create a migration after editing the schema        |
| `db:deploy` / `db:reset` / `db:seed` | Apply migrations / drop + re-apply + seed / seed only                     |
| `db:studio`                          | Prisma Studio                                                             |

## Environment variables

See `.env.example`. Validated at boot by `src/config/env.schema.ts` (zod) — the app refuses to start on a missing or malformed value.

| Variable                                                                       | Required | Notes                                                  |
| ------------------------------------------------------------------------------ | -------- | ------------------------------------------------------ |
| `NODE_ENV`, `PORT`                                                             | no       | defaults `development`, `3000`                         |
| `CORS_ORIGINS`                                                                 | no       | comma-separated                                        |
| `DATABASE_URL`                                                                 | yes      | postgres URL                                           |
| `REDIS_URL`                                                                    | yes      | redis URL                                              |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`                                      | yes      | ≥ 32 chars                                             |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | no       | default to Mailpit; set for production                 |
| `LLM_API_KEY`, `LLM_MODEL`                                                     | no       | Anthropic key for AI intake; empty = feature off       |
| `WHATSAPP_*`, `GOOGLE_MAPS_KEY`, `S3_*`                                        | later    | used from later milestones                             |
| `SEED_ADMIN_EMAIL`                                                             | no       | email of the seeded admin (default `admin@wazn.local`) |

## Architecture

Clean Architecture per feature module. Dependencies point inward:
`presentation → application → domain ← infrastructure`.

```
src/
  config/                 env schema (zod) + typed AppConfigService
  common/
    domain/               DomainError, ErrorKind (framework-free)
    presentation/         ApiExceptionFilter → { code, message, details? }, ValidationPipe
    infrastructure/prisma PrismaService (the only PrismaClient)
  modules/<feature>/
    domain/               entities, value objects, repository interfaces, domain errors
    application/          one use case per action
    infrastructure/       Prisma repositories, external clients
    presentation/         controllers + DTOs (class-validator, Swagger)
  generated/prisma/       Prisma client (generated, git-ignored)
prisma/
  schema.prisma, migrations/, seed.ts, seed-data.ts
```

### Conventions

- **Errors**: throw a subclass of `DomainError` with a stable `code` and an `ErrorKind`; the filter maps the kind to HTTP status. Clients localize by `code`.
- **Versioning**: URI versioning, default `v1` (`/v1/...`). `/health` and `/docs` are unversioned.
- **Money**: whole SAR `Int` for prices; `Decimal` for commission. No floats for money.
- **Time**: stored in UTC; clients display Asia/Riyadh.
- **Geo**: `branches.location` is a PostGIS `geography(Point,4326)` **generated from `lat`/`lng`** (GiST-indexed). Write `lat`/`lng`; query `location` with `ST_DWithin`.
- Rules Prisma can't model (CHECK constraints, generated columns) live in the migration SQL. "One LIVE offer per plan" is enforced in the offers use cases.

## Auth

Email + one-time code, then a JWT access token (15 min) and an opaque refresh token (30 days).
Email is the sign-in identity; phone is optional on the account and collected at booking.

| Endpoint                    | Notes                                                                                      |
| --------------------------- | ------------------------------------------------------------------------------------------ |
| `POST /v1/auth/otp/request` | `{ email, locale? }`. Emails a 6-digit code (Arabic or English).                           |
| `POST /v1/auth/otp/verify`  | `{ email, code, locale? }` → session. Creates a MEMBER on first sign-in (`isNewUser`).     |
| `POST /v1/auth/refresh`     | `{ refreshToken }` → new session. **Every refresh returns a new refresh token; store it.** |
| `POST /v1/auth/logout`      | `{ refreshToken }` → 204. Revokes that sign-in.                                            |
| `GET /v1/me`                | Bearer token required.                                                                     |

- **Secure by default:** a global guard requires `Authorization: Bearer <accessToken>` on every route; `@Public()` opts out.
- **OTP limits (per address, in Redis):** valid 5 min, 5 wrong attempts burns the code, 60 s resend cooldown, 5 codes per hour. Plus 20 requests/min per IP on `/auth` (in-memory).
- **Storage:** OTPs are stored as HMAC(email:code) in Redis; refresh tokens as HMAC in Postgres. Neither is stored in plain text.
- **Rotation + reuse detection:** a refresh token works once. Reusing an old one revokes every token from that sign-in.
- **Email in development:** everything goes to Mailpit (`npm run db:up` starts it). Open http://localhost:8025 to read the codes. In production, set the `SMTP_*` and `MAIL_FROM` variables for any provider.

Error codes: `INVALID_EMAIL`, `OTP_COOLDOWN`, `OTP_TOO_MANY_REQUESTS`, `INVALID_OTP` (`details.attemptsLeft`), `OTP_EXPIRED`, `OTP_ATTEMPTS_EXCEEDED`, `INVALID_REFRESH_TOKEN`, `UNAUTHENTICATED`, `RATE_LIMITED`.

## Member API (v1)

All prices are whole SAR. Times are UTC ISO strings (show in Asia/Riyadh). Full schemas: `/docs`.

| Endpoint                                                                 | Auth      | Notes                                                                                                                                               |
| ------------------------------------------------------------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/branches/nearby?lat&lng&radiusKm&gender&months&hasOffer&limit`  | public    | Map. Nearest first (PostGIS `ST_DWithin`, default 10 km, max 50). `gender=WOMEN/MEN` also includes MIXED.                                           |
| `GET /v1/branches/search?q&…`                                            | public    | Gym name (EN/AR) or district. Same filters.                                                                                                         |
| `GET /v1/branches/:id`                                                   | public    | Gym page: plans (1/3/6/12), live offer, terms, `verifiedDaysAgo`, `isPriceStale`, `twelveMonthCost`.                                                |
| `GET /v1/compare?ids=a,b[,c,d]`                                          | public    | 2–4 branches, cheapest 12-month plan each, `bestValueBranchId`.                                                                                     |
| `GET /v1/gyms/:gymId`, `GET /v1/gyms/:gymId/posts`                       | public    | Gym profile (brand color, cover, bio, Instagram, followers, branches) and its reels/photos, newest first.                                           |
| `POST /v1/gyms/:gymId/views`, `POST /v1/gyms/:gymId/posts/:postId/views` | public    | Count page and reel views for the portal's analytics (rate-limited).                                                                                |
| `GET /v1/gym/me`                                                         | gym staff | Caller's gym, role and permissions.                                                                                                                 |
| `GET /v1/gym/overview`                                                   | owner/mgr | Last 30 days: followers, page and reel views, bookings, check-ins, conversion, sales, commission, payout, daily series, top posts, recent bookings. |
| `GET /v1/gym/bookings?status=`                                           | owner/mgr | Paid bookings, newest first, masked phones; managers see their branch.                                                                              |
| `GET/PATCH /v1/gym/profile`, `POST /v1/gym/profile/{cover\|logo}`        | owner     | Bio (EN/AR), Instagram, brand color; cover/logo upload (JPEG/PNG/WebP ≤ 5 MB, checked by file signature).                                           |
| `GET/POST /v1/gym/posts`, `DELETE /v1/gym/posts/:id`                     | owner/mgr | Reels (MP4 ≤ 50 MB + poster image) and photos; published immediately.                                                                               |
| `POST /v1/partner-requests`                                              | public    | "Partner with Wazn" form (5 per 10 min per client).                                                                                                 |
| `GET /v1/me/following`, `PUT/DELETE /v1/me/following/:gymId`             | member    | Follow / unfollow a gym (idempotent) → `{ following, followerCount }`.                                                                              |
| `PATCH /v1/me`                                                           | member    | `{ name?, locale?, phone?, whatsappOptIn? }`. Phone is required before the first booking.                                                           |
| `POST /v1/bookings`                                                      | member    | `{ planId }` → locks today's price (offer if live) + joining fee; `PENDING_PAYMENT`, held 15 min.                                                   |
| `POST /v1/bookings/:id/pay`                                              | member    | `{ method: MADA \| APPLE_PAY \| CARD, cardNumber? }` → charges `totalAmount`; `ISSUED`, code valid `code_validity_days`.                            |
| `GET /v1/me/bookings`, `GET /v1/me/bookings/:id`                         | member    | Newest first. Status is already `EXPIRED` once past expiry.                                                                                         |
| `POST /v1/bookings/:id/cancel`                                           | member    | While `PENDING_PAYMENT` or `ISSUED`. Paid bookings are refunded in full.                                                                            |
| `GET /v1/me/saved`, `PUT/DELETE /v1/me/saved/:branchId`                  | member    | `{ alertMode: BELOW_PRICE \| ANY_OFFER \| OFF, alertBelow? }`                                                                                       |
| `POST /v1/reports`                                                       | member    | `{ type, branchId, bookingId?, details }`. `PRICE_MISMATCH` needs the booking.                                                                      |
| `POST /v1/gym/codes/verify`                                              | gym staff | `{ code }` (lenient: `7k42` works). Masked phone + first name, `paidAmount` (null = unpaid).                                                        |
| `POST /v1/gym/codes/:code/confirm`                                       | gym staff | Check-in: atomic ISSUED → CONFIRMED; commission = locked price × gym rate (or default), exact to the halala.                                        |

Rules worth knowing:

- **Featured plan** (map pin / list row): the requested `months`, otherwise the lowest monthly price.
- **Offers** count only when `LIVE` (admin-approved) and inside `[startsAt, endsAt)`.
- **12-month cost** = joining fee + first term (offer price if live) + renewal price for the remaining terms.
- **Booking**: partner gyms only; one active booking per plan per member; the code is the QR content.
- **Payment** (in the app): the member pays locked price + joining fee; the desk collects nothing and only checks in. Wazn keeps the commission and pays the gym the rest. The gateway sits behind the `PaymentGateway` port; today it is `MockPaymentGateway` (approves any card except one ending in `0002`). Cancel refunds in full; a paid code that expires unused is refunded automatically. Unpaid codes are refused at the desk (`BOOKING_NOT_PAID`).
- **Portal permissions**: owner = everything; branch manager = overview, bookings (own branch), posts, check-in; front desk = check-in only.
- **Demo activity** (`prisma/seed-demo.ts`): 30 demo members, follows, 30 days of views and paid bookings, so the portal has data locally. Portal logins: `owner@pulse.test` (and `owner@lumina.test`, `owner@flow.test`, `owner@summit.test`, `owner@nour.test`, `owner@tide.test` in Jeddah, `owner@gulf.test` in Al Khobar/Dammam), `hittin.manager@pulse.test`, `malqa.desk@pulse.test`.
- **Media**: covers, reels and photos are served from `public/media` at `/media/…` (relative URLs in the API; the app prefixes the API host). Production moves them to object storage + CDN.
- **Staff scope**: staff only see codes of their gym, and of their branch if they have one. Other gyms' codes return `BOOKING_NOT_FOUND`.
- **Expiry**: reads treat overdue `PENDING_PAYMENT`/`ISSUED` as `EXPIRED`; a cron (`@nestjs/schedule`, every minute) updates stored rows and refunds paid ones.

## Deploy

A `Dockerfile` builds the server (also used for `prisma migrate deploy` and the seed). The full
server setup (website + API + Postgres/PostGIS + Redis + HTTPS) is in the `wazn-deploy` folder.
`DEMO_DEPLOYMENT=true` lets a shared demo server (NODE_ENV=production) use `DEMO_OTP_CODE`.

## AI offer intake (admin)

`POST /v1/admin/intake/extract` (multipart: `gymId`, `text`, `url`, `image`) sends a gym's post to
Claude and returns **suggestions only**: offers matched to the gym's plans and coupon codes, each with
the source words as evidence, a confidence, and any rule problem (`NO_PLAN`, `NO_END_DATE`,
`PRICE_NOT_LOWER`, …). Nothing is saved.

- `POST /v1/admin/intake/offers` puts a reviewed offer in the review queue as `PENDING_REVIEW`
  (`source = ai:<platform>`). It still needs **Approve** in Offer review to go live. "Was" is always the
  plan's real price, never the post's.
- `POST /v1/admin/intake/coupons` adds a code **paused**. Coupons cost the gym, so the owner turns it on.
- Links are fetched server-side with an SSRF guard (public IPs only, checked at connect time,
  redirects re-checked, 1 MB / 8 s caps). Instagram/Snapchat pages usually need a login: paste the
  caption or a screenshot instead. No crawling or scraping of accounts.
- The model answers through a forced tool call; the JSON is validated (zod) and bad items dropped.
  Post text is fenced as untrusted data in the prompt.
- Tests use `ScriptedOfferExtractor` / `FixedPageReader`; they never call the internet.

## Seed data

Two datasets (`SEED_DATASET`):

- **`real`** (default, the shared site): real gyms with public prices — Fitness Time, Gold's Gym,
  Body Masters, Body Masters Express, PureGym — listed for comparison (no booking). Prices are the
  annual list prices published by Argaam (June 2026); each plan stores its `sourceUrl`, and
  `termsKnown=false` hides joining fee and terms on the site until confirmed. Plus **Wazn Demo Gym**
  (bookable, with portal staff) so booking, payment and check-in can be tried. Re-running on a
  database that had fixtures removes the fixture gyms.
- **`fixtures`**: the full test dataset (10 made-up gyms, offers, coupons, statements…). The e2e
  tests need it: `SEED_DATASET=fixtures npm run db:seed` before `npm run test:e2e`.

Real photos and exact pins come from Google Maps: set `GOOGLE_MAPS_KEY`, then Admin → Gyms →
**Link to Google Maps**. Photos are shown with their attribution, as Google requires.

## AI discovery (admin)

Claude with Anthropic's server-side **web search** looks for gym prices, offers and discount codes
city by city (`DISCOVERY_CITIES`, at most `DISCOVERY_MAX_SEARCHES` searches each), nightly at 02:00
Riyadh when `DISCOVERY_ENABLED=true`, or on demand (Admin → AI discovery → Search now).

- Each finding is validated (zod), matched to a known gym by name (strict: unsure ⇒ "new gym"),
  checked with the offer/coupon rules, and fingerprinted, so the same deal from several pages, or
  one rejected before, never comes back.
- **Nothing is published by the engine.** Approve: offer → LIVE (`source = ai:web`), price change →
  plan updated with its source, code → coupon added paused, new gym → LISTED gym, placed via Google
  Maps when the key is set.
- Web search must be enabled for the organization in the Anthropic Console.

Sign in with any of these (codes arrive in Mailpit):

| Email                       | Role                          |
| --------------------------- | ----------------------------- |
| `SEED_ADMIN_EMAIL`          | Admin                         |
| `owner@pulse.test`          | Pulse owner                   |
| `hittin.manager@pulse.test` | Pulse branch manager (Hittin) |
| `malqa.desk@pulse.test`     | Pulse front desk (Al Malqa)   |
| `sara@member.test`          | Member                        |

## Commits

Conventional Commits, enforced by commitlint. Pre-commit runs lint-staged (ESLint + Prettier).
