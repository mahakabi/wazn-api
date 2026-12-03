import { type EmailAddress } from '../email-address';

export const DEMO_LOGINS = Symbol('DEMO_LOGINS');

/**
 * Shared demo accounts (the demo gym's staff, a member) whose sign-in code is fixed and handed to
 * the team, instead of emailed to an inbox only one person can read.
 */
export interface DemoLogins {
  /** The fixed code for a demo address, or null for everyone else. */
  codeFor(email: EmailAddress): string | null;
}
