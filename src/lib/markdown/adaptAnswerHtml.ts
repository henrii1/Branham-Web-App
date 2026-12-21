import { FEATURES, SITE_URL, contactHref } from "@/lib/site/site";

/**
 * Biblevangel shows an answer's References (the sermon citations at the end
 * of Bible answers) and the Reader Note after it closed, behind a native
 * <details> drop-down labelled with the section's own heading. Everything
 * from the References heading (and the rule above it) to the end of the
 * answer goes inside. BranhamSermons.ai returns the HTML unchanged.
 *
 * Runs on HTML from our own renderMarkdown (same safety argument as
 * citations.ts): no outside HTML reaches it.
 */
const REFERENCES_HEADING_RE = /(?:<hr\s*\/?>\s*)?<h([2-6])[^>]*>\s*(?:<strong>)?\s*(References|Referencias|Références)\s*:?\s*(?:<\/strong>)?\s*<\/h\1>/i;

export function adaptAnswerHtml(html: string): string {
  if (!FEATURES.collapsedReferences || !html) return html;
  const m = REFERENCES_HEADING_RE.exec(html);
  if (!m) return html;
  const before = html.slice(0, m.index);
  const rest = html.slice(m.index + m[0].length);
  return `${before}<details class="answer-references"><summary>${m[2]}</summary>${rest}</details>`;
}

/**
 * A stored FAQ answer as this site shows it, applied where FAQ rows are read
 * (lib/db/seo-queries.ts), so the page, its preview image and the HTML search
 * engines read all agree. BranhamSermons.ai: unchanged. Biblevangel:
 * - BranhamSermons.ai's email (a few answers offer help by email) becomes the
 *   contact page — Biblevangel shows no email address;
 * - the sentence inviting readers to the WhatsApp channel ("You can also join
 *   our WhatsApp channel…", in "How do I become a Christian?") is dropped:
 *   the channel is BranhamSermons.ai's.
 */
const BRANHAM_EMAIL_MD_RE = /\[info@branhamsermons\.ai\]\(mailto:info@branhamsermons\.ai\)|info@branhamsermons\.ai/g;
const WHATSAPP_SENTENCE_MD_RE = /(?<=[.!?])[ \t]+[^.!?\n]*\]\(https:\/\/whatsapp\.com\/channel\/[^)]*\)[^.!?\n]*[.!?]/g;

export function adaptAnswerMarkdown(markdown: string): string {
  if (!markdown) return markdown;
  let out = markdown;
  if (FEATURES.contactForm) {
    const contact = `${SITE_URL}${contactHref("en")}`;
    out = out.replace(BRANHAM_EMAIL_MD_RE, `[${contact.replace(/^https:\/\//, "")}](${contact})`);
  }
  if (!FEATURES.whatsappChannel) out = out.replace(WHATSAPP_SENTENCE_MD_RE, "");
  return out;
}
