import { notFound, permanentRedirect, redirect } from "next/navigation";
import type { Metadata } from "next";
import { fetchAdjacentSeoPages, fetchFollowupKind, fetchNatureSeriesPosition, fetchSeoPage } from "@/lib/db/seo-queries";
import { SeoShell } from "@/components/seo/SeoShell";
import { renderMarkdown } from "@/lib/markdown/render";
import { postprocessChatResponse } from "@/lib/markdown/chatPostprocess";
import { createClient } from "@/lib/supabase/server";
import { SITE_NAME, SITE_URL, siteTitle, FEATURES, SITES } from "@/lib/site/site";


interface PageProps {
  params: Promise<{ slug: string }>;
}

function stripMarkdownToPlain(md: string): string {
  return md
    .replace(/#{1,6}\s+/g, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^>\s+/gm, "")
    .replace(/^---$/gm, "")
    .replace(/\n{2,}/g, " ")
    .replace(/\n/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}


export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = await fetchSeoPage(slug);

  if (!page) {
    return { title: "Not Found" };
  }

  const title = siteTitle(page.meta_title || `${page.question} | ${SITE_NAME}`);
  const description =
    page.meta_description || stripMarkdownToPlain(page.answer_markdown).slice(0, 155);
  const canonicalUrl = `${SITE_URL}/q/${slug}`;

  return {
    title: { absolute: title },
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: canonicalUrl },
    // No explicit `images` here — Next.js auto-detects the per-slug
    // opengraph-image.tsx route in this same directory and injects its
    // URL into openGraph/twitter metadata automatically. An explicit
    // `images` key here would silently override that with a stale value.
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "article",
      siteName: SITE_NAME,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function SeoQuestionPage({ params }: PageProps) {
  const { slug } = await params;

  // Auto-redirect logged-in users to their profile language version.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("language")
      .eq("user_id", user.id)
      .maybeSingle();
    const lang = profile?.language;
    if (lang === "es") redirect(`/es/q/${slug}`);
    if (lang === "fr") redirect(`/fr/q/${slug}`);
  }

  const [page, adjacent] = await Promise.all([
    fetchSeoPage(slug),
    fetchAdjacentSeoPages(slug),
  ]);

  if (!page) {
    notFound();
  }
  const followupKind = await fetchFollowupKind(page.group_id);
  // The nature series moved to Biblevangel: its pages redirect there, permanently.
  if (followupKind === "nature" && !FEATURES.natureSeries) permanentRedirect(`${SITES.biblevangel.url}/q/${slug}`);
  const series = followupKind === "nature" ? await fetchNatureSeriesPosition(slug, "en") : null;

  const canonicalUrl = `${SITE_URL}/q/${slug}`;
  const prevUrl = adjacent.prev ? `${SITE_URL}/q/${adjacent.prev.slug}` : null;
  const nextUrl = adjacent.next ? `${SITE_URL}/q/${adjacent.next.slug}` : null;
  const answerPlain = stripMarkdownToPlain(page.answer_markdown);
  const ogImageUrl = `${canonicalUrl}/opengraph-image`;

  const appOrg = {
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
  };

  // Article — NOT QAPage. QAPage is reserved by Google for pages with
  // user-submitted answers (forums/community Q&A); using it for a single
  // site-authored answer violates the QAPage usage policy and fails Rich
  // Results validation. Article is the correct type for an authored answer
  // and carries the freshness signal (dateModified) Google wants.
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: page.question,
    description: page.meta_description || answerPlain.slice(0, 155),
    articleBody: answerPlain,
    inLanguage: page.language || "en",
    datePublished: page.created_at,
    dateModified: page.updated_at,
    mainEntityOfPage: { "@type": "WebPage", "@id": canonicalUrl },
    image: ogImageUrl,
    author: appOrg,
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      url: SITE_URL,
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/logo.png`,
        width: 1024,
        height: 1024,
      },
    },
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${SITE_URL}/chat`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "FAQ",
        item: `${SITE_URL}/faq`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: page.question,
        item: canonicalUrl,
      },
    ],
  };

  const processedAnswer = postprocessChatResponse(page.answer_markdown);
  const ssrAnswerHtml = renderMarkdown(processedAnswer);

  return (
    <>
      {/* Each structured data type in its own script tag — required by Google */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {/* rel=prev/next help non-Google engines build the site graph and give
          Googlebot extra discovery links for adjacent /q pages — a known
          remedy for "crawled — currently not indexed" leaf pages. */}
      {prevUrl && <link rel="prev" href={prevUrl} />}
      {nextUrl && <link rel="next" href={nextUrl} />}
      {/* Full answer rendered server-side for search crawlers.
          Visually hidden; identical to what users see after the typewriter animation. */}
      <div
        className="sr-only"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: ssrAnswerHtml }}
      />
      <SeoShell
        slug={slug}
        question={page.question}
        answerMarkdown={page.answer_markdown}
        ragContext={page.rag_context}
        retrievalQuery={page.robust_query}
        conversationSummary={page.conversation_summary}
        followupKind={followupKind}
        series={series}
        nextPage={adjacent.nextWrapped}
        language={page.language ?? "en"}
        langHrefs={{
          en: `/q/${slug}`,
          es: `/es/q/${slug}`,
          fr: `/fr/q/${slug}`,
        }}
      />
    </>
  );
}
