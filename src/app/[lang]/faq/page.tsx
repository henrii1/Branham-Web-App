import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site/SiteHeader";
import { notFound } from "next/navigation";
import { fetchFaqGroups, fetchFaqListItems } from "@/lib/db/seo-queries";
import { groupFaqItems } from "@/lib/faq/groups";
import { FaqGroups } from "@/components/seo/FaqGroups";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SITE_NAME, SITE_URL } from "@/lib/site/site";
import { FAQ_PAGE_DESCRIPTION } from "@/lib/faq/faqPageCopy";

const OG_IMAGE = `${SITE_URL}/opengraph-image`;

const SUPPORTED_LANGS = ["es", "fr"] as const;
type SupportedLang = (typeof SUPPORTED_LANGS)[number];

const LANG_META: Record<
  SupportedLang,
  { title: string; description: string; label: string; subtitle: string }
> = {
  es: {
    title: `Preguntas de fe | ${SITE_NAME}`,
    description: FAQ_PAGE_DESCRIPTION.es,
    label: "Preguntas de fe",
    subtitle: FAQ_PAGE_DESCRIPTION.es,
  },
  fr: {
    title: `Questions de foi | ${SITE_NAME}`,
    description: FAQ_PAGE_DESCRIPTION.fr,
    label: "Questions de foi",
    subtitle: FAQ_PAGE_DESCRIPTION.fr,
  },
};

interface PageProps {
  params: Promise<{ lang: string }>;
}

export function generateStaticParams() {
  return SUPPORTED_LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { lang } = await params;
  if (!SUPPORTED_LANGS.includes(lang as SupportedLang)) return { title: "Not Found" };
  const l = lang as SupportedLang;
  const meta = LANG_META[l];
  return {
    title: { absolute: meta.title },
    description: meta.description,
    robots: { index: true, follow: true },
    alternates: {
      canonical: `${SITE_URL}/${l}/faq`,
      languages: {
        en: `${SITE_URL}/faq`,
        es: `${SITE_URL}/es/faq`,
        fr: `${SITE_URL}/fr/faq`,
        "x-default": `${SITE_URL}/faq`,
      },
    },
    openGraph: {
      title: meta.title,
      description: meta.description,
      url: `${SITE_URL}/${l}/faq`,
      type: "website",
      images: [{ url: OG_IMAGE }],
      siteName: SITE_NAME,
    },
  };
}

export default async function LocalizedFaqPage({ params }: PageProps) {
  const { lang } = await params;
  if (!SUPPORTED_LANGS.includes(lang as SupportedLang)) notFound();
  const l = lang as SupportedLang;

  const [pages, groups] = await Promise.all([fetchFaqListItems(l), fetchFaqGroups()]);
  const sections = groupFaqItems(pages, groups);
  const faqItems = pages.map((p) => ({
    slug: p.slug,
    question: p.question,
    metaDescription: p.meta_description,
  }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: l,
    mainEntity: faqItems.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.metaDescription ?? item.question,
      },
    })),
  };

  const langHrefs = { en: "/faq", es: "/es/faq", fr: "/fr/faq" };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <div className="flex min-h-dvh flex-col bg-background">
        <SiteHeader lang={l} langHrefs={langHrefs} tone="night" />

        <main className="flex-1">
          <div className="mx-auto max-w-4xl px-4 py-10 xl:max-w-[56rem]">
            <h1 className="font-display mb-2 text-3xl text-foreground lg:text-4xl">
              {LANG_META[l].label}
            </h1>
            <p className="mb-8 max-w-2xl text-sm text-zinc-500 dark:text-zinc-400">
              {LANG_META[l].subtitle}
            </p>

            <nav className="sr-only" aria-label="All questions">
              {faqItems.map((item) => (
                <Link key={item.slug} href={`/${l}/q/${item.slug}`}>
                  {item.question}
                </Link>
              ))}
            </nav>

            <FaqGroups nature={sections.nature} bible={sections.bible} doctrinal={sections.doctrinal} language={l} slugPrefix={`/${l}/q`} />

          </div>
          <SiteFooter language={l} />
        </main>
      </div>
    </>
  );
}