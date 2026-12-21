/**
 * Which site this build is. One codebase serves two sites, each built and
 * deployed on its own (see docs/biblevangel-plan.md):
 *
 * - "branham": BranhamSermons.ai — sermon search, Bible and doctrinal FAQ,
 *   Family Altar, WhatsApp channel, admin tools. The default.
 * - "biblevangel": Biblevangel.org — the nature series, Bible questions and
 *   Bible search, the general Family Altar, contact form. No sermon search,
 *   no doctrinal FAQ, nothing that names Brother Branham.
 *
 * Chosen at build time by NEXT_PUBLIC_SITE (inlined into server and browser
 * code alike), so every module can read it at load time and features that a
 * site doesn't have are dropped from its bundle.
 */

export type SiteId = "branham" | "biblevangel";

export const SITE_ID: SiteId = process.env.NEXT_PUBLIC_SITE === "biblevangel" ? "biblevangel" : "branham";
export const IS_BIBLEVANGEL = SITE_ID === "biblevangel";
export const IS_BRANHAM = !IS_BIBLEVANGEL;

interface SiteInfo {
  /** Public name, as written everywhere visible. */
  name: string;
  /** Canonical origin, no trailing slash. */
  url: string;
  host: string;
}

export const SITES: Record<SiteId, SiteInfo> = {
  branham: { name: "BranhamSermons.ai", url: "https://branhamsermons.ai", host: "branhamsermons.ai" },
  biblevangel: { name: "Biblevangel", url: "https://biblevangel.org", host: "biblevangel.org" },
};

export const SITE = SITES[SITE_ID];
/** This site's canonical origin, e.g. "https://branhamsermons.ai". */
export const SITE_URL = SITE.url;
export const SITE_NAME = SITE.name;

/** What each site has. Read these instead of testing the site id. */
export const FEATURES = {
  /**
   * The evangelism home page (night sky, nature series, films, Bible). On
   * BranhamSermons.ai the chat is the home page instead.
   */
  homePage: IS_BIBLEVANGEL,
  /** Sermon search in the chat, the Bible/Sermons switch, the passages panel. */
  sermonSearch: IS_BRANHAM,
  /** Doctrinal FAQ pages and section. */
  doctrinalFaq: IS_BRANHAM,
  /** The Christianity Seen in Nature series. BranhamSermons.ai redirects its pages to Biblevangel. */
  natureSeries: IS_BIBLEVANGEL,
  /** The links page in the social bios (/links). BranhamSermons.ai's redirects to Biblevangel's. */
  linksPage: IS_BIBLEVANGEL,
  /** WhatsApp channel invitations. Biblevangel invites people to follow its socials instead. */
  whatsappChannel: IS_BRANHAM,
  /** Postmark welcome email after sign-up. */
  welcomeEmail: IS_BRANHAM,
  /** Admin tools (FAQ, Family Altar, bulk email). */
  admin: IS_BRANHAM,
  /** Family Altar shows the general-audience version only (no sermon quotes, no names). */
  generalAltarOnly: IS_BIBLEVANGEL,
  /** A contact form instead of a visible email address. */
  contactForm: IS_BIBLEVANGEL,
  /** Answers' References and Reader Notes start closed. */
  collapsedReferences: IS_BIBLEVANGEL,
  /** The one-minute site tour video (recorded on BranhamSermons.ai). */
  siteTour: IS_BRANHAM,
} as const;

/** Visible contact address (BranhamSermons.ai only; Biblevangel uses /contact). */
export const CONTACT_EMAIL = "info@branhamsermons.ai";

/** Where "Contact" links go on this site. */
export function contactHref(lang: string): string {
  if (!FEATURES.contactForm) return `mailto:${CONTACT_EMAIL}`;
  return lang === "fr" || lang === "es" ? `/${lang}/contact` : "/contact";
}

/** Stored FAQ titles end in " | BranhamSermons.ai"; on Biblevangel they carry its name instead. */
export function siteTitle(title: string): string {
  return IS_BIBLEVANGEL ? title.replace(/\s*\|\s*BranhamSermons\.ai\s*$/i, ` | ${SITE_NAME}`) : title;
}

/** Biblevangel's Turnstile widget (public key; the secret is TURNSTILE_SECRET_KEY on the Worker). */
export const TURNSTILE_SITE_KEY = "0x4AAAAAAG60E2KJ8Ul25dsi";
