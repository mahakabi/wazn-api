import { z } from 'zod';

const MIN_SECRET_LENGTH = 32;

const optionalString = z.string().trim().optional().default('');

/**
 * Single source of truth for environment variables. The app refuses to boot when
 * anything required is missing or malformed, instead of failing later at runtime.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter((origin) => origin.length > 0),
      ),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),

    JWT_ACCESS_SECRET: z.string().min(MIN_SECRET_LENGTH),
    JWT_REFRESH_SECRET: z.string().min(MIN_SECRET_LENGTH),
    OTP_SECRET: z.string().min(MIN_SECRET_LENGTH),

    // Defaults point at Mailpit from docker-compose (UI: http://localhost:8025).
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().positive().default(1025),
    SMTP_SECURE: z.stringbool().default(false),
    SMTP_USER: optionalString,
    SMTP_PASS: optionalString,
    MAIL_FROM: z.string().default('Wazn <no-reply@wazn.local>'),
    /** Brevo API key: send over HTTPS instead of SMTP (needed where SMTP ports are blocked). */
    BREVO_API_KEY: optionalString,
    // Shared demo accounts: these addresses sign in with this fixed code (no email sent).
    DEMO_LOGIN_EMAILS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((email) => email.trim().toLowerCase())
          .filter((email) => email.length > 0),
      ),
    DEMO_LOGIN_CODE: z
      .string()
      .trim()
      .regex(/^(\d{6})?$/, 'must be 6 digits')
      .default(''),

    WHATSAPP_TOKEN: optionalString,
    WHATSAPP_PHONE_ID: optionalString,
    GOOGLE_MAPS_KEY: optionalString,
    /** Moyasar keys (test or live). Both empty = the built-in test checkout, no money moves. */
    MOYASAR_PUBLISHABLE_KEY: optionalString,
    MOYASAR_SECRET_KEY: optionalString,
    S3_ENDPOINT: optionalString,
    S3_BUCKET: optionalString,
    S3_KEY: optionalString,
    S3_SECRET: optionalString,
    /** Anthropic API key for AI offer intake (admin). Empty = the feature says it's off. */
    LLM_API_KEY: optionalString,
    LLM_MODEL: z.string().trim().min(1).default('claude-sonnet-5-5'),

    /** AI discovery: searches the web nightly for gym offers and prices (needs LLM_API_KEY). */
    DISCOVERY_ENABLED: z.stringbool().default(false),
    DISCOVERY_CITIES: z
      .string()
      .default('Riyadh,Jeddah')
      .transform((value) =>
        value
          .split(',')
          .map((city) => city.trim())
          .filter((city) => city.length > 0),
      ),
    /** Web searches per city per run: the cost cap. */
    DISCOVERY_MAX_SEARCHES: z.coerce.number().int().min(1).max(30).default(6),

    /**
     * Demo/testing only: every sign-in code is this value (still emailed, rate-limited and
     * single-use), so testers without the mailbox can sign in. Refused in production.
     */
    DEMO_OTP_CODE: z.preprocess(
      // docker-compose passes unset variables as "": treat that as not set.
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z
        .string()
        .trim()
        .regex(/^\d{6}$/, 'must be 6 digits')
        .optional(),
    ),
    /**
     * A shared demo server runs as production (HTTPS, secure cookies) but still wants the demo
     * code. This must be set on purpose; real production leaves it unset.
     */
    DEMO_DEPLOYMENT: z.stringbool().default(false),
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' || env.DEMO_DEPLOYMENT || env.DEMO_OTP_CODE === undefined,
    {
      message: 'DEMO_OTP_CODE must not be set in production (unless DEMO_DEPLOYMENT=true)',
      path: ['DEMO_OTP_CODE'],
    },
  );

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  return result.data;
}
