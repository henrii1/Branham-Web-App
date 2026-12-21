import type { MetadataRoute } from "next";
import { fetchPublishedPageIndex } from "@/lib/db/seo-queries";
import { FEATURES, SITE_URL } from "@/lib/site/site";


// Rendered per request, not prerendered at build: FAQ entries are added
// from the admin UI, and a build-time sitemap would leave them out until
// the next deploy. (No persistent incremental cache is configured on
// Cloudflare, so revalidate-based ISR wouldn't refresh it either.)
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [enPages, esPages, frPages] = await Promise.all([
    fetchPublishedPageIndex("en"),
    fetchPublishedPageIndex("es"),
    fetchPublishedPageIndex("fr"),
  ]);

  const enEntries: MetadataRoute.Sitemap = enPages.map((page) => ({
    url: `${SITE_URL}/q/${page.slug}`,
    lastModified: new Date(page.updated_at),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  const esEntries: MetadataRoute.Sitemap = esPages.map((page) => ({
    url: `${SITE_URL}/es/q/${page.slug}`,
    lastModified: new Date(page.updated_at),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const frEntries: MetadataRoute.Sitemap = frPages.map((page) => ({
    url: `${SITE_URL}/fr/q/${page.slug}`,
    lastModified: new Date(page.updated_at),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  const page = (path: string, priority: number, changeFrequency: "weekly" | "monthly" | "yearly", fresh = true) => ({
    url: `${SITE_URL}${path}`,
    ...(fresh ? { lastModified: new Date() } : {}),
    changeFrequency,
    priority,
  });
  const allLangs = (path: string) => [path, `/es${path}`, `/fr${path}`];

  return [
    // Home: the evangelism page in each language (Biblevangel), or the chat (BranhamSermons.ai).
    ...(FEATURES.homePage ? ["", "/fr", "/es"].map((p) => page(p, p ? 0.9 : 1.0, "weekly")) : [page("", 1.0, "weekly")]),
    ...(FEATURES.homePage ? [page("/chat", 0.9, "weekly")] : []),
    ...(FEATURES.doctrinalFaq ? allLangs("/faq").map((p, i) => page(p, i ? 0.8 : 0.9, "weekly")) : []),
    ...allLangs("/about").map((p) => page(p, 0.5, "yearly", false)),
    ...(FEATURES.linksPage ? allLangs("/links").map((p) => page(p, 0.4, "monthly", false)) : []),
    ...(FEATURES.contactForm ? allLangs("/contact").map((p) => page(p, 0.3, "yearly", false)) : []),
    // The Christianity Seen in Nature series page.
    ...(FEATURES.natureSeries ? allLangs("/faq/nature").map((p) => page(p, 0.8, "weekly")) : []),
    // Every Bible question by topic.
    ...allLangs("/faq/bible").map((p) => page(p, 0.8, "weekly")),
    // The Family Altar.
    ...allLangs("/altar").map((p) => page(p, 0.7, "weekly")),
    ...enEntries,
    ...esEntries,
    ...frEntries,
  ];
}
