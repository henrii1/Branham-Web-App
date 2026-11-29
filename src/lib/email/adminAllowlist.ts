const ADMIN_EMAILS = ["info@branhamsermons.ai", "admin@branhamsermons.ai"];

/**
 * True if `email` (case-insensitive) is one of the two hardcoded operator
 * accounts allowed to use the bulk-email tool. Never sourced from an env
 * var or DB flag — see the design spec's Access control section.
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

const STAFF_DOMAIN = "@branhamsermons.ai";
const STAFF_EMAILS = ["emeraldhenry3@gmail.com", "henryemerald33@gmail.com"];

/**
 * True for the team: any @branhamsermons.ai account, plus the addresses in
 * STAFF_EMAILS. Sign-in verifies the address (Google or an emailed code), so
 * the domain can't be claimed without its mailbox. Used for staff-only
 * conveniences that expose nothing private (sharing the general-audience
 * Family Altar); admin tools stay behind isAdminEmail.
 */
export function isStaffEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.toLowerCase();
  return e.endsWith(STAFF_DOMAIN) || STAFF_EMAILS.includes(e);
}
