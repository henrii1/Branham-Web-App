import type { Metadata } from "next";
import { AltarView } from "./AltarView";
import { ImageResponse } from "next/og";
import { fetchPublishedAltarDay, fetchPublishedAltarDays } from "@/lib/altar/queries";
import { ALTAR_STRINGS, GENERAL_META_DESCRIPTION, altarDayHref, altarHref } from "@/lib/altar/strings";
import { generalAltarRow } from "@/lib/altar/general";
import { ALTAR_IMAGE_DOMAIN, ALTAR_IMAGE_SIZES, ALTAR_OG_BRAND, loadNewsreader, renderAltarImage, type AltarImageFormat } from "@/lib/altar/renderAltarOgImage";
import type { AltarLanguage, FamilyAltarDay } from "@/lib/altar/types";
import { FEATURES, SITE_NAME, SITE_URL } from "@/lib/site/site";


/**
 * `general`: the general-audience version (/altar/r, lib/altar/general.ts).
 * It isn't indexed: search engines keep the one Family Altar at /altar.
 */
export function buildAltarMetadata(language: AltarLanguage, general = false): Metadata {
  general ||= FEATURES.generalAltarOnly;
  const s = ALTAR_STRINGS[language];
  const description = general ? GENERAL_META_DESCRIPTION[language] : s.metaDescription;
  const url = (l: AltarLanguage) => `${SITE_URL}${altarHref(l, general)}`;
  return {
    title: { absolute: `${s.pageTitle} | ${SITE_NAME}` },
    description,
    // On BranhamSermons.ai the general version (/altar/r) isn't indexed; on Biblevangel it is the Family Altar.
    robots: general && !FEATURES.generalAltarOnly ? { index: false, follow: true } : { index: true, follow: true },
    alternates: {
      canonical: url(language),
      languages: { en: url("en"), es: url("es"), fr: url("fr"), "x-default": url("en") },
    },
    openGraph: { title: s.pageTitle, description, url: url(language), type: "website", siteName: SITE_NAME },
  };
}

/** The row a day link shows: the page's language, else English. */
function dayLanguages(language: AltarLanguage): AltarLanguage[] {
  return language === "en" ? ["en"] : [language, "en"];
}

function longDate(day: string, locale: string): string {
  const d = new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  return d.charAt(0).toUpperCase() + d.slice(1);
}

/** Metadata for one day's link: the devotion title and verse, for link previews. */
export async function buildAltarDayMetadata(language: AltarLanguage, day: string, general = false): Promise<Metadata> {
  general ||= FEATURES.generalAltarOnly;
  const s = ALTAR_STRINGS[language];
  const base = buildAltarMetadata(language, general);
  const url = `${SITE_URL}${altarDayHref(language, day, general)}`;
  const dayUrl = (l: AltarLanguage) => `${SITE_URL}${altarDayHref(l, day, general)}`;
  const found = await fetchPublishedAltarDay(day, dayLanguages(language)).catch(() => null);
  const row = found && general ? generalAltarRow(found) : found;
  const title = row?.title ? `${row.title} | ${s.pageTitle}` : `${s.pageTitle}: ${longDate(day, s.locale)}`;
  const description = row ? `“${row.scripture_text}” ${row.scripture_ref} (${row.bible_version})` : general ? GENERAL_META_DESCRIPTION[language] : s.metaDescription;
  return {
    ...base,
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: { en: dayUrl("en"), es: dayUrl("es"), fr: dayUrl("fr"), "x-default": dayUrl("en") },
    },
    openGraph: { title, description, url, type: "article", siteName: SITE_NAME },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * One day's image: the link preview (opengraph-image.tsx in both day routes,
 * format "og") or the shareable post/story image (/api/altar/image).
 */
export async function renderAltarDayImage(language: AltarLanguage, day: string, format: AltarImageFormat = "og", init?: ResponseInit, general = false): Promise<ImageResponse> {
  general ||= FEATURES.generalAltarOnly;
  const s = ALTAR_STRINGS[language];
  const found = await fetchPublishedAltarDay(day, dayLanguages(language)).catch(() => null);
  const row = found && general ? generalAltarRow(found) : found;
  const content = {
    label: s.pageTitle,
    dateLabel: longDate(day, s.locale),
    verse: row?.scripture_text ?? null,
    reference: row?.scripture_ref ?? null,
    version: row?.bible_version ?? null,
    title: row?.title ?? null,
  };
  const drawn = Object.values(content).join("") + ALTAR_OG_BRAND + ALTAR_IMAGE_DOMAIN + "“”…KJVLSGRV1909";
  const [regular, medium] = await Promise.all([loadNewsreader(drawn, 400), loadNewsreader(drawn, 500)]);
  const fonts = [
    ...(regular ? [{ name: "Newsreader", data: regular, weight: 400 as const, style: "normal" as const }] : []),
    ...(medium ? [{ name: "Newsreader", data: medium, weight: 500 as const, style: "normal" as const }] : []),
  ];
  return new ImageResponse(renderAltarImage(content, day, format), { ...ALTAR_IMAGE_SIZES[format], ...(fonts.length ? { fonts } : {}), ...init });
}

export async function AltarPage({ language, focusDay, general = false }: { language: AltarLanguage; focusDay?: string; general?: boolean }) {
  general ||= FEATURES.generalAltarOnly;
  let all: FamilyAltarDay[] = [];
  try {
    all = await fetchPublishedAltarDays(dayLanguages(language), focusDay);
  } catch (err) {
    console.error("Family Altar load failed:", err);
  }
  // The general version is filtered here, on the server: the page never receives the original text.
  if (general) all = all.map(generalAltarRow);
  return (
    <AltarView
      language={language}
      general={general}
      rows={all.filter((r) => r.language === language)}
      englishRows={language === "en" ? [] : all.filter((r) => r.language === "en")}
      focusDay={focusDay}
    />
  );
}
