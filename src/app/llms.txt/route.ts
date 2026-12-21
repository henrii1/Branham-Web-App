import { fetchPublishedPageIndex, type SeoPageIndexRow } from "@/lib/db/seo-queries";
import { IS_BIBLEVANGEL, SITE_NAME, SITE_URL } from "@/lib/site/site";


/**
 * Strip markdown to a short plain-text snippet suitable for the `: notes`
 * portion of an llms.txt list item. Keeps the line single-line and bounded.
 */
function snippet(md: string, maxChars = 160): string {
  const plain = md
    .replace(/#{1,6}\s+/g, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^>\s+/gm, "")
    .replace(/^---$/gm, "")
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (plain.length <= maxChars) return plain;
  return plain.slice(0, maxChars - 1).trimEnd() + "…";
}

function buildLlmsTxt(pages: SeoPageIndexRow[]): string {
  const questionLines = pages.map((p) => `- [${p.question}](${SITE_URL}/q/${p.slug}): ${snippet(p.meta_description ?? p.question)}`);
  return [...(IS_BIBLEVANGEL ? biblevangelIntro() : branhamIntro()), ...questionLines, "", ...(IS_BIBLEVANGEL ? biblevangelResources() : branhamResources()), "", "## Optional", "", `- [Sitemap](${SITE_URL}/sitemap.xml): Machine-readable URL index.`, ""].join("\n");
}

function branhamIntro(): string[] {
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} (also known as Branham Sermons Assistant and Branham Sermons AI) is a free place to search the sermons of William Marrion Branham and study the Bible. Sermon search finds what he preached, with every quote cited by sermon date and paragraph. Bible search answers questions about Scripture from Scripture.`,
    "",
    "Where to start: the chat at `/` (Sermon search; Bible search at `/chat?mode=bible`); Questions of Faith (prepared answers) at `/faq`; Bible Questions Answered at `/faq/bible`; a daily Family Altar devotion at `/altar`. Answer pages exist at `/q/{slug}` and are linked below.",
    "",
    "## Supported Languages",
    "",
    "- **English** — full corpus (~1,200 sermons indexed). Chat at `/`; FAQ at `/faq`.",
    "- **Spanish (Español)** — 385 sermons indexed. FAQ at `/es/faq`; answer pages at `/es/q/{slug}`.",
    "- **French (Français)** — 359 sermons indexed. FAQ at `/fr/faq`; answer pages at `/fr/q/{slug}`.",
    "",
    "## Questions of Faith",
    "",
  ];
}

function branhamResources(): string[] {
  return [
    "## Resources",
    "",
    `- [Chat](${SITE_URL}/): Sermon search (William Branham's sermons, every quote cited) and Bible search, in English, Spanish or French.`,
    `- [Questions of Faith](${SITE_URL}/faq): Prepared answers, Bible and doctrinal. Also at /es/faq and /fr/faq.`,
    `- [Bible Questions Answered](${SITE_URL}/faq/bible): Every Bible question already answered, by topic. Also at /es/faq/bible and /fr/faq/bible.`,
    `- [Family Altar](${SITE_URL}/altar): A short daily devotion for families. Also at /es/altar and /fr/altar.`,
    `- [About](${SITE_URL}/about): What the site is, where to start, and what it is not. Also at /es/about and /fr/about.`,
  ];
}

function biblevangelIntro(): string[] {
  return [
    `# ${SITE_NAME}`,
    "",
    `> ${SITE_NAME} is a free place to see what creation shows about God and to study the Bible. For anyone, whatever they believe, Christianity Seen in Nature is a series on what creation shows about God. For Christians, Bible search answers questions about Scripture from Scripture, and the Family Altar is a short daily devotion. Every answer cites the verses it rests on.`,
    "",
    "Where to start: the home page at `/` (also `/fr`, `/es`); Christianity Seen in Nature at `/faq/nature` (a series read in order); Bible Questions Answered at `/faq/bible`; Bible search at `/chat`; the Family Altar at `/altar`. Answer pages exist at `/q/{slug}` (also `/fr/q/{slug}`, `/es/q/{slug}`) and are linked below.",
    "",
    "## Questions answered",
    "",
  ];
}

function biblevangelResources(): string[] {
  return [
    "## Resources",
    "",
    `- [Home](${SITE_URL}/): What nature shows about God, Bible answers and the daily devotion. Also at /fr and /es.`,
    `- [Christianity Seen in Nature](${SITE_URL}/faq/nature): What creation shows about God, for anyone whatever they believe; read in order. Also at /fr/faq/nature and /es/faq/nature.`,
    `- [Bible Questions Answered](${SITE_URL}/faq/bible): Every Bible question already answered, by topic. Also at /fr/faq/bible and /es/faq/bible.`,
    `- [Ask the Bible](${SITE_URL}/chat): Answers drawn from Scripture, in English, French or Spanish.`,
    `- [Family Altar](${SITE_URL}/altar): A short daily devotion for families. Also at /fr/altar and /es/altar.`,
    `- [About](${SITE_URL}/about): What the site is and where to start. Also at /fr/about and /es/about.`,
    `- [Contact](${SITE_URL}/contact): Write to us.`,
  ];
}

export async function GET() {
  try {
    const pages = await fetchPublishedPageIndex();
    const body = buildLlmsTxt(pages);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        // Cache for an hour at the edge; SEO pages don't churn often.
        "Cache-Control": "public, max-age=3600, s-maxage=3600",
      },
    });
  } catch (err) {
    console.error("Failed to build llms.txt:", err);
    return new Response(`# ${SITE_NAME}\n\n> Service temporarily unavailable.\n`, {
      status: 200,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}