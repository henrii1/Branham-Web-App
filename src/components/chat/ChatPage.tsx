import type { Metadata } from "next";
import Link from "next/link";
import { ChatShell } from "@/components/chat/ChatShell";
import { fetchTopPublishedSeoPages } from "@/lib/db/seo-queries";
import { POSITIONING, SITE_TITLE } from "@/lib/site/positioning";
import { IS_BIBLEVANGEL, SITE_NAME, SITE_URL } from "@/lib/site/site";

const OG_IMAGE = `${SITE_URL}/opengraph-image`;

const KEYWORDS = IS_BIBLEVANGEL
  ? ["Ask the Bible", "Bible questions and answers", "Bible study", "what does the Bible say", "Christianity seen in nature", "does God exist"]
  : [
      "Branham Sermons Assistant",
      "Branham Sermons AI",
      "Branham Sermons search",
      "Branham Sermons",
      "Branham messages",
      "William Branham Messages",
      "William Branham Doctrines",
      "William Branham Beliefs",
      "Branham",
      "Bible study",
      "Bible questions and answers",
      "Branham en español",
      "Branham en français",
      "sermones de Branham",
      "sermons de Branham",
    ];

/**
 * The chat's metadata. On BranhamSermons.ai the chat is the home page, so
 * both / and /chat name / as the canonical address; on Biblevangel the chat
 * (Bible search) lives at /chat.
 */
export function buildChatMetadata(): Metadata {
  const canonical = IS_BIBLEVANGEL ? `${SITE_URL}/chat` : SITE_URL;
  return {
    title: { absolute: SITE_TITLE },
    description: POSITIONING.en.medium,
    keywords: KEYWORDS,
    robots: { index: true, follow: true },
    alternates: { canonical },
    openGraph: {
      title: SITE_TITLE,
      description: POSITIONING.en.medium,
      url: canonical,
      type: "website",
      images: [{ url: OG_IMAGE }],
      siteName: SITE_NAME,
    },
    twitter: { card: "summary_large_image", title: SITE_TITLE, description: POSITIONING.en.medium, images: [OG_IMAGE] },
  };
}

/** The chat screen, with a crawlable summary and links for search engines. */
export async function ChatPage({ welcomeEmail, mode }: { welcomeEmail?: string; mode?: string }) {
  const topQuestions = await fetchTopPublishedSeoPages(8);
  return (
    <>
      {/* Crawlable entry point for search engines. Visually hidden; gives
          crawlers an h1, description, and links to the FAQ and top /q/ pages
          without changing the chat-first UI. */}
      <div className="sr-only" aria-hidden="true">
        {IS_BIBLEVANGEL ? (
          <>
            <h1>Ask the Bible</h1>
            <p>
              Ask a question about the Bible and get an answer drawn from Scripture, with every verse cited.
              Available in English, French (Français) and Spanish (Español).
            </p>
            <nav aria-label="Bible questions">
              <Link href="/faq/bible">Bible Questions Answered</Link>
              <Link href="/faq/nature">Christianity Seen in Nature</Link>
              {topQuestions.map((q) => (
                <Link key={q.slug} href={`/q/${q.slug}`}>{q.question}</Link>
              ))}
            </nav>
          </>
        ) : (
          <>
            <h1>Search the Sermons of William Branham, Study the Bible</h1>
            <p>
              BranhamSermons.ai is a free place to search the sermons of William Marrion Branham and study the
              Bible. Sermon search finds what Brother Branham preached, with every quote cited to the sermon and
              paragraph. Bible search answers questions about Scripture from Scripture. Available in English,
              French (Français) and Spanish (Español): sermons de Branham, sermones de Branham.
            </p>
            <nav aria-label="Questions of Faith">
              <Link href="/faq">Browse Questions of Faith</Link>
              {topQuestions.map((q) => (
                <Link key={q.slug} href={`/q/${q.slug}`}>{q.question}</Link>
              ))}
            </nav>
          </>
        )}
      </div>
      <ChatShell
        triggerWelcomeEmail={welcomeEmail === "1"}
        initialSearchMode={mode === "bible" || mode === "sermons" ? mode : undefined}
      />
    </>
  );
}
