import { createClient } from "@supabase/supabase-js";
import { FAQ_GROUP_COLUMNS, groupFaqItems, groupName, isFollowupFaqKind, type FaqGroup, type FollowupFaqKind } from "@/lib/faq/groups";
import { seriesOf, type SeriesPosition } from "@/lib/faq/series";
import { unstable_cache } from "next/cache";
import { FEATURES } from "@/lib/site/site";
import { adaptAnswerMarkdown } from "@/lib/markdown/adaptAnswerHtml";
import { HIDDEN_ON_BIBLEVANGEL } from "@/lib/faq/siteFaqs";

export interface SeoCacheRow {
  slug: string;
  question: string;
  robust_query: string;
  answer_markdown: string;
  rag_context: string;
  conversation_summary: string | null;
  language: string;
  published: boolean;
  meta_title: string | null;
  meta_description: string | null;
  group_id: string | null;
  created_at: string;
  updated_at: string;
}

export const FAQ_LIST_CACHE_TAG = "faq-list";

// ── Which FAQs this site shows ─────────────────────────────────────────
// BranhamSermons.ai: doctrinal and Bible FAQs (the nature series moved to
// Biblevangel; its pages redirect there). Biblevangel: nature and Bible FAQs,
// minus the Bible pages in HIDDEN_ON_BIBLEVANGEL. A missing group counts as
// doctrinal. Every public list below is filtered through `shownHere`, so a
// page another site owns drops out of every list, sitemap and link.
const SITE_KINDS: string[] = [
  ...(FEATURES.doctrinalFaq ? ["doctrinal"] : []),
  "bible",
  ...(FEATURES.natureSeries ? ["nature"] : []),
];

/** The kind of the page's group ("doctrinal" when it has none). */
async function kindLookup(): Promise<(groupId: string | null | undefined) => string> {
  const kinds = new Map((await fetchAllFaqGroups()).map((g) => [g.id, g.kind as string]));
  return (groupId) => (groupId && kinds.get(groupId)) || "doctrinal";
}

/** Whether this site shows a page of this kind and slug. */
function isShownHere(kind: string, slug: string): boolean {
  if (!SITE_KINDS.includes(kind)) return false;
  return FEATURES.doctrinalFaq || !HIDDEN_ON_BIBLEVANGEL.includes(slug);
}

async function shownHere<T extends { slug: string; group_id?: string | null }>(rows: T[]): Promise<T[]> {
  const kindOf = await kindLookup();
  return rows.filter((r) => isShownHere(kindOf(r.group_id), r.slug));
}

const SEO_COLUMNS =
  "slug, question, robust_query, answer_markdown, rag_context, conversation_summary, language, published, meta_title, meta_description, group_id, created_at, updated_at" as const;

function getPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  );
}

export async function fetchSeoPage(
  slug: string,
  language = "en",
): Promise<SeoCacheRow | null> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("seo_cache")
    .select(SEO_COLUMNS)
    .eq("slug", slug)
    .eq("language", language)
    .eq("published", true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  // A nature page is still returned where the series moved away, so the
  // page can redirect it to the site that has it now.
  const kind = (await kindLookup())(data.group_id);
  if (!isShownHere(kind, data.slug) && !(kind === "nature" && !FEATURES.natureSeries)) return null;
  return { ...data, answer_markdown: adaptAnswerMarkdown(data.answer_markdown) };
}

// EN-only by design — used on the landing page which is always English.
export async function fetchTopPublishedSeoPages(
  limit = 8,
): Promise<Pick<SeoCacheRow, "slug" | "question">[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("seo_cache")
    .select("slug, question, group_id")
    .eq("published", true)
    .eq("language", "en")
    .order("created_at", { ascending: true })
    .limit(limit * 4);

  if (error) throw error;
  return (await shownHere(data ?? [])).slice(0, limit).map(({ slug, question }) => ({ slug, question }));
}

export type SeoPageIndexRow = Pick<SeoCacheRow, "slug" | "question" | "meta_description" | "updated_at">;

/**
 * Every published page's address, question and dates, without the answer or
 * the passages: for the sitemap, llms.txt and the build's page list. Reading
 * the full rows (rag_context is large) for every page exceeds the database's
 * statement timeout.
 */
export async function fetchPublishedPageIndex(language = "en"): Promise<SeoPageIndexRow[]> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("seo_cache")
    .select("slug, question, meta_description, updated_at, group_id")
    .eq("published", true)
    .eq("language", language)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return (await shownHere(data ?? [])).map(({ group_id: _g, ...row }) => row);
}

export type FaqListRow = Pick<SeoCacheRow, "slug" | "question" | "meta_description"> & { group_id: string | null };

export const fetchFaqListItems = (language = "en") =>
  unstable_cache(
    async (): Promise<FaqListRow[]> => {
      const supabase = getPublicClient();
      const query = (columns: string) =>
        supabase
          .from("seo_cache")
          .select(columns)
          .eq("published", true)
          .eq("language", language)
          .order("created_at", { ascending: true });
      let { data, error } = await query("slug, question, meta_description, group_id");
      // 42703: group_id doesn't exist yet (migration 016 not run) — list
      // without groups rather than breaking the FAQ page.
      if (error?.code === "42703") ({ data, error } = await query("slug, question, meta_description"));
      if (error) throw error;
      return shownHere(((data ?? []) as unknown as FaqListRow[]).map((r) => ({ ...r, group_id: r.group_id ?? null })));
    },
    ["faq-list", language],
    // Tagged so admin publish/edit routes can expire it immediately.
    { revalidate: 3600, tags: [FAQ_LIST_CACHE_TAG] },
  )();

/** The FAQ groups this site shows. */
export async function fetchFaqGroups(): Promise<FaqGroup[]> {
  return (await fetchAllFaqGroups()).filter((g) => SITE_KINDS.includes(g.kind));
}

/** All FAQ groups ([] if the table doesn't exist yet). Same cache tag as the list. */
export const fetchAllFaqGroups = () =>
  unstable_cache(
    async (): Promise<FaqGroup[]> => {
      const { data, error } = await getPublicClient()
        .from("faq_groups")
        .select(FAQ_GROUP_COLUMNS)
        .order("created_at", { ascending: true });
      if (error) {
        if (error.code === "42P01" || error.code === "PGRST205") return [];
        throw error;
      }
      return (data ?? []) as FaqGroup[];
    },
    ["faq-groups"],
    { revalidate: 3600, tags: [FAQ_LIST_CACHE_TAG] },
  )();

/** The Christianity Seen in Nature series in one language: its parts, in order. */
export async function fetchNatureSeries(language: string) {
  const [items, groups] = await Promise.all([fetchFaqListItems(language), fetchFaqGroups()]);
  return groupFaqItems(items, groups).nature;
}

/** A nature question's place in the Christianity Seen in Nature series. */
export async function fetchNatureSeriesPosition(slug: string, language: string): Promise<SeriesPosition | null> {
  const nature = await fetchNatureSeries(language);
  const entries = seriesOf(nature);
  const i = entries.findIndex((e) => e.slug === slug);
  if (i < 0) return null;
  const pick = (e: (typeof entries)[number] | undefined) => (e ? { slug: e.slug, question: e.question } : null);
  return {
    number: entries[i].number,
    total: entries.length,
    part: entries[i].part,
    partName: groupName(nature[entries[i].part - 1].group!, language),
    first: pick(entries[0])!,
    prev: pick(entries[i - 1]),
    next: pick(entries[i + 1]),
  };
}

/** The page's group kind when its follow-ups are answered from Scripture. */
export async function fetchFollowupKind(groupId: string | null): Promise<FollowupFaqKind | null> {
  if (!groupId) return null;
  const kind = (await fetchAllFaqGroups()).find((g) => g.id === groupId)?.kind;
  return isFollowupFaqKind(kind) ? kind : null;
}

export interface AdjacentSeoPage {
  slug: string;
  question: string;
}

/**
 * Returns the previous and next published SEO page relative to `slug`,
 * ordered by created_at ascending. Used to wire up internal cross-links
 * (rel="prev" / rel="next" in head + visible "Next →" footer) so each
 * /q page is no longer a dead-end leaf with no peer links — a known
 * cause of "crawled — currently not indexed" in Search Console.
 */
export async function fetchAdjacentSeoPages(slug: string, language = "en"): Promise<{
  prev: AdjacentSeoPage | null;
  next: AdjacentSeoPage | null;
  /** The visible "Next" link: like `next`, but the newest page wraps around
   * to the first, so FAQs added from the admin tools (always last) still
   * lead somewhere. `prev`/`next` stay linear for rel="prev"/"next". */
  nextWrapped: AdjacentSeoPage | null;
}> {
  const supabase = getPublicClient();
  const { data, error } = await supabase
    .from("seo_cache")
    .select("slug, question, group_id")
    .eq("published", true)
    .eq("language", language)
    .order("created_at", { ascending: true });

  if (error) throw error;
  const pages: AdjacentSeoPage[] = (await shownHere(data ?? [])).map(({ slug, question }) => ({ slug, question }));
  const idx = pages.findIndex((p) => p.slug === slug);
  if (idx === -1) return { prev: null, next: null, nextWrapped: null };
  const next = idx < pages.length - 1 ? pages[idx + 1] : null;
  return {
    prev: idx > 0 ? pages[idx - 1] : null,
    next,
    nextWrapped: next ?? (pages.length > 1 ? pages[0] : null),
  };
}
