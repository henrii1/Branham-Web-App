/** Official pages, used by the site footer, About, the links page and the calls to action. */
export { CONTACT_EMAIL } from "./site";

export const WHATSAPP_CHANNEL_URL = "https://whatsapp.com/channel/0029VbE5R3qLI8YY3HEfmh0d";

/** The YouTube channel by its id, which stays the same when the @handle is renamed. */
export const YOUTUBE_CHANNEL_ID = "UCz3k8Gyt9GLgGsOIP2JBPWg";
export const YOUTUBE_CHANNEL_URL = `https://www.youtube.com/channel/${YOUTUBE_CHANNEL_ID}`;

// The same accounts serve both sites for now (they are being renamed to the
// Scripture-focused names); change a link here only.
export const SOCIAL_LINKS = {
  whatsapp: WHATSAPP_CHANNEL_URL,
  youtube: YOUTUBE_CHANNEL_URL,
  instagram: "https://www.instagram.com/branhamsermons.ai",
  facebook: "https://www.facebook.com/share/1A2ybQezGf/",
  tiktok: "https://www.tiktok.com/@branham.sermons.as",
  x: "https://x.com/branhamsermon",
} as const;

export type SocialKey = keyof typeof SOCIAL_LINKS;

/** Biblevangel's "Follow us" invitation, in this order (the WhatsApp channel stays with BranhamSermons.ai). */
export const FOLLOW_KEYS: SocialKey[] = ["youtube", "tiktok", "instagram", "facebook"];
