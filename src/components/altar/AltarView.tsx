"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useAuth } from "@/components/auth/AuthGate";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SITE_NAV, chatHref } from "@/lib/site/home";
import { ReferencePopover } from "@/components/chat/ReferencePopover";
import { isAdminEmail, isStaffEmail } from "@/lib/email/adminAllowlist";
import { renderMarkdown } from "@/lib/markdown/render";
import { applyCitations } from "@/lib/markdown/citations";
import { ALTAR_STRINGS, ALTAR_VIEW_COOKIE, altarDayHref, altarHref, type AltarStrings } from "@/lib/altar/strings";
import { CopyButton } from "@/components/site/CopyButton";
import { AltarShareButton } from "./AltarShareButton";
import { SiteFooter } from "@/components/site/SiteFooter";
import { WHATSAPP_CHANNEL_URL } from "@/lib/site/social";
import { FEATURES, SITE_URL } from "@/lib/site/site";
import { FollowUs } from "@/components/site/FollowUs";
import { addDays, localTodayIso, mondayOf, weekDays } from "@/lib/altar/week";
import { postJson } from "@/components/admin/faq/AdminDialog";
import type { AltarLanguage, FamilyAltarDay } from "@/lib/altar/types";

const AltarAdmin = dynamic(() => import("./AltarAdmin").then((m) => ({ default: m.AltarAdmin })), { ssr: false });

// The reader's local calendar date. Server render has no local date, so it
// renders a neutral state and the browser fills in "today" on hydration.
const subscribeNoop = () => () => {};
const useLocalToday = () => useSyncExternalStore(subscribeNoop, () => localTodayIso(), () => null);

function FlameIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3c.5 3-2.5 4.5-2.5 8a2.5 2.5 0 0 0 5 0c0-1.2-.5-2-1-2.8 2.3 1 4 3.3 4 6.3a5.5 5.5 0 0 1-11 0C6.5 9.5 10 7.5 12 3Z" />
      <path d="M5 21h14" />
    </svg>
  );
}

const fmt = (iso: string, locale: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { ...opts, timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function AltarView({
  language,
  rows,
  englishRows,
  focusDay,
  general = false,
}: {
  language: AltarLanguage;
  /** The general-audience version (/altar/r): rows arrive already filtered (lib/altar/general.ts). */
  general?: boolean;
  /** From a day link (/altar/2026-10-12): open that day and its week. */
  focusDay?: string;
  /** Ready rows in this page's language (current + next week). */
  rows: FamilyAltarDay[];
  /** English rows, for the "read in English" fallback on es/fr pages. */
  englishRows: FamilyAltarDay[];
}) {
  const s = ALTAR_STRINGS[language];
  const { user } = useAuth();
  // The admin tools edit the stored text, so they stay on the regular page.
  const isAdmin = isAdminEmail(user?.email) && !general;
  const today = useLocalToday();
  const [picked, setPicked] = useState<string | null>(null);
  const [showEnglish, setShowEnglish] = useState(false);
  // Admin-only preview of next week. Readers never see it: it isn't in the
  // public data until its Monday begins somewhere (migration 015), so the
  // admin rows come from the admin route, in any status.
  const [viewNext, setViewNext] = useState(false);
  const [nextRows, setNextRows] = useState<FamilyAltarDay[] | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const nextWeekStart = today ? addDays(mondayOf(today), 7) : null;

  useEffect(() => {
    if (!isAdmin || !viewNext || !nextWeekStart) return;
    let cancelled = false;
    postJson<{ ok: boolean; rows: FamilyAltarDay[] }>("/api/admin/altar/week", { week_start: nextWeekStart }).then(({ data }) => {
      if (!cancelled && data?.ok) setNextRows(data.rows);
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, viewNext, nextWeekStart, reloadKey]);

  const byDay = useMemo(() => {
    const m = new Map(rows.map((r) => [r.day, r]));
    for (const r of nextRows ?? []) if (r.status === "ready") m.set(r.day, r);
    return m;
  }, [rows, nextRows]);
  const enByDay = useMemo(() => new Map(englishRows.map((r) => [r.day, r])), [englishRows]);

  // Whoever opens the general version keeps it: the middleware sends their
  // later Family Altar visits to /altar/r. "?full" on the regular page undoes it.
  useEffect(() => {
    if (FEATURES.generalAltarOnly) return; // Biblevangel: the general version is the only one.
    if (general) document.cookie = `${ALTAR_VIEW_COOKIE}=general; path=/; max-age=31536000; samesite=lax`;
    else if (new URLSearchParams(window.location.search).has("full")) document.cookie = `${ALTAR_VIEW_COOKIE}=; path=/; max-age=0; samesite=lax`;
  }, [general]);

  if (!today) {
    return <div className="flex h-dvh items-center justify-center bg-background" aria-busy="true" />;
  }

  const previewing = isAdmin && viewNext;
  const thisMonday = mondayOf(today);
  const week = weekDays(previewing ? nextWeekStart! : mondayOf(focusDay ?? today));
  const isThisWeek = week[0] === thisMonday;
  const selected = picked && week.includes(picked) ? picked : previewing ? week[0] : focusDay && week.includes(focusDay) ? focusDay : today;
  const idx = week.indexOf(selected);
  const row = byDay.get(selected) ?? null;
  const fallback = !row && language !== "en" ? (enByDay.get(selected) ?? null) : null;
  const shown = row ?? (showEnglish ? fallback : null);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader lang={language} langHrefs={{ en: altarHref("en", general), es: altarHref("es", general), fr: altarHref("fr", general) }} tone="night" />
      <h1 className="sr-only">{s.pageTitle}</h1>

      <div className="flex flex-1 flex-col lg:flex-row lg:items-start">
        {/* Week: strip on phones, list on desktop */}
        <nav aria-label={s.thisWeek} className="shrink-0 border-b border-zinc-200 bg-[var(--surface-base)] px-3 py-2.5 lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:w-64 lg:self-start lg:overflow-y-auto lg:border-r lg:border-b-0 lg:bg-[var(--surface-sidebar)] lg:px-3 lg:py-5 dark:border-zinc-800">
          <div className="mb-2 flex items-baseline justify-between px-1 lg:mb-3 lg:flex-col lg:gap-0.5 lg:px-2">
            {previewing || isThisWeek ? (
              <h2 className="text-xs font-medium text-zinc-500 lg:text-sm lg:text-foreground dark:text-zinc-400">{previewing ? "Next week (preview)" : s.thisWeek}</h2>
            ) : (
              <Link prefetch={false} href={altarHref(language, general)} className="text-xs font-medium text-amber-800 underline-offset-2 hover:underline lg:text-sm dark:text-amber-300">
                {s.goToToday}
              </Link>
            )}
            <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
              {cap(fmt(week[0], s.locale, { month: "short", day: "numeric" }))} – {fmt(week[6], s.locale, { month: "short", day: "numeric" })}
            </span>
          </div>
          {isAdmin && (previewing || isThisWeek) && (
            <div className="mb-2 flex gap-1 rounded-lg bg-zinc-100 p-0.5 text-xs lg:mx-2 lg:mb-3 dark:bg-zinc-800" role="group" aria-label="Admin: which week">
              {[
                ["This week", false],
                ["Next week", true],
              ].map(([label, next]) => (
                <button
                  key={String(label)}
                  type="button"
                  aria-pressed={viewNext === next}
                  onClick={() => {
                    setViewNext(next as boolean);
                    setPicked(null);
                  }}
                  className={`flex-1 rounded-md px-2 py-1 font-medium ${viewNext === next ? "bg-[var(--surface-base)] text-foreground shadow-sm" : "text-zinc-500 dark:text-zinc-400"}`}
                >
                  {label as string}
                </button>
              ))}
            </div>
          )}
          <ol className="grid grid-cols-7 gap-1 lg:grid-cols-1 lg:gap-0.5">
            {week.map((d) => {
              const r = byDay.get(d) ?? (language !== "en" ? enByDay.get(d) : undefined);
              const isToday = d === today;
              const isSel = d === selected;
              return (
                <li key={d}>
                  <button
                    type="button"
                    onClick={() => setPicked(d)}
                    aria-current={isSel ? "date" : undefined}
                    aria-label={`${cap(fmt(d, s.locale, { weekday: "long", month: "long", day: "numeric" }))}${isToday ? `, ${s.today}` : ""}`}
                    className={`flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 transition-colors lg:grid lg:grid-cols-[1fr_auto] lg:items-baseline lg:gap-x-2 lg:px-2.5 lg:py-2 lg:text-left ${
                      isSel ? "lg:bg-[var(--surface-base)] lg:shadow-sm lg:ring-1 lg:ring-zinc-200 dark:lg:ring-zinc-700" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <span className="text-[11px] text-zinc-500 lg:text-sm lg:font-medium lg:text-foreground dark:text-zinc-400">
                      {cap(fmt(d, s.locale, { weekday: "short" }))}
                      {isToday && <span className="ml-1.5 hidden text-xs font-medium text-amber-700 lg:inline dark:text-amber-400">{s.today}</span>}
                    </span>
                    <span
                      className={`grid h-8 w-8 place-items-center rounded-full text-sm font-medium tabular-nums lg:h-auto lg:w-auto lg:text-xs lg:font-normal ${
                        isSel
                          ? isToday ? "bg-amber-700 text-white lg:bg-transparent lg:text-zinc-500 dark:bg-amber-400 dark:text-zinc-900" : "bg-zinc-900 text-white lg:bg-transparent lg:text-zinc-500 dark:bg-zinc-100 dark:text-zinc-900"
                          : isToday ? "text-amber-700 dark:text-amber-400 lg:text-zinc-500" : "text-foreground lg:text-zinc-500"
                      }`}
                    >
                      {Number(d.slice(8))}
                    </span>
                    <span className="hidden truncate text-xs text-zinc-500 lg:col-span-2 lg:block dark:text-zinc-400">{r?.scripture_ref ?? "—"}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="min-w-0 flex-1">
          <div className="mx-auto flex max-w-[42rem] flex-col gap-7 px-5 py-7 lg:px-10 lg:py-12">
            <div className="flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
              {selected === today && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-800/60 dark:bg-amber-900/20 dark:text-amber-300">{s.today}</span>
              )}
              {cap(fmt(selected, s.locale, { weekday: "long", month: "long", day: "numeric", year: "numeric" }))}
              {shown && !previewing && (
                <AltarShareButton
                  url={`${window.location.origin}${altarDayHref(language, selected, general)}`}
                  title={shown.title ? `${s.pageTitle}: ${shown.title}` : s.pageTitle}
                  verse={shown.scripture_text}
                  reference={shown.scripture_ref}
                  day={selected}
                  language={language}
                  s={s}
                  general={general}
                  generalUrl={!general && isStaffEmail(user?.email) ? `${window.location.origin}${altarDayHref(language, selected, true)}` : undefined}
                />
              )}
            </div>

            {previewing && (
              <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-900/20 dark:text-blue-200">
                Preview: readers can&apos;t see next week yet. It goes live on Monday at each reader&apos;s own midnight (from Sunday 10:00 UTC for the earliest time zones).
              </p>
            )}
            {isAdmin && <AltarAdmin day={selected} language={language} row={row} today={today} onChanged={() => setReloadKey((k) => k + 1)} />}

            {shown ? (
              <>
                {fallback && showEnglish && (
                  <p className="text-xs text-zinc-500">
                    {s.shownInEnglish}{" "}
                    <button type="button" className="underline" onClick={() => setShowEnglish(false)}>{s.hide}</button>
                  </p>
                )}
                <Devotional row={shown} s={ALTAR_STRINGS[shown.language]} general={general} />
              </>
            ) : fallback ? (
              <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-amber-300 p-5 dark:border-amber-800/60">
                <h1 className="font-display text-xl text-foreground">{s.unavailableTitle}</h1>
                <p className="text-sm text-zinc-600 dark:text-zinc-300">{s.unavailableBody}</p>
                <button type="button" onClick={() => setShowEnglish(true)} className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm font-medium dark:border-zinc-700">
                  {s.readInEnglish}
                </button>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-zinc-300 p-5 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                {rows.length === 0 && englishRows.length === 0 ? s.emptyWeek : s.notReady}
              </p>
            )}

            {!previewing && <AltarCta s={s} language={language} />}

            <nav className="grid grid-cols-2 gap-3 border-t border-zinc-200 pt-5 dark:border-zinc-800" aria-label={s.thisWeek}>
              {[idx - 1, idx + 1].map((i, k) =>
                i >= 0 && i < 7 ? (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setPicked(week[i])}
                    className={`flex min-w-0 flex-col gap-0.5 rounded-xl border border-zinc-200 px-3 py-2.5 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800 ${k === 1 ? "items-end text-right" : "items-start text-left"}`}
                  >
                    <span className="text-[11px] text-zinc-500">{k === 0 ? s.previousDay : s.nextDay}</span>
                    <span className="max-w-full truncate text-sm font-medium text-foreground">
                      {cap(fmt(week[i], s.locale, { weekday: "long" }))}
                    </span>
                  </button>
                ) : (
                  <span key={k} />
                ),
              )}
            </nav>
          </div>
          <SiteFooter language={language} />
        </main>
      </div>
      <ReferencePopover />
    </div>
  );
}

function Devotional({ row, s, general }: { row: FamilyAltarDay; s: AltarStrings; general: boolean }) {
  const [copied, setCopied] = useState(false);
  const html = (md: string | null) => (md ? applyCitations(renderMarkdown(md)) : "");
  const prose = "chat-markdown prose prose-zinc max-w-none break-words dark:prose-invert prose-p:leading-relaxed";

  // Copy the whole devotion, citations included, with the day's link.
  const devotionMarkdown = () =>
    [
      `> ${row.scripture_text}`,
      `${row.scripture_ref} (${row.bible_version})`,
      `## ${row.title}`,
      `### ${s.reflection}`,
      row.reflection_markdown,
      row.sermon_quotes_markdown && `### ${s.fromSermons}\n\n${row.sermon_quotes_markdown}`,
      `### ${s.talkTogether}`,
      row.discussion_questions.map((q, i) => `${i + 1}. ${q}`).join("\n"),
      `### ${s.prayerPoints}`,
      row.prayer_intro,
      row.prayer_points.map((p) => `- ${p}`).join("\n"),
      `${SITE_URL}${altarDayHref(row.language, row.day, general)}`,
    ]
      .filter(Boolean)
      .join("\n\n");

  async function copyPrayer() {
    const text = [row.prayer_intro, ...row.prayer_points.map((p) => `• ${p}`)].filter(Boolean).join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard refused; nothing to undo */
    }
  }

  return (
    <article data-message-lang={row.language} className="flex flex-col gap-7">
      <figure className="m-0 flex flex-col gap-3">
        <blockquote className="font-display m-0 text-2xl leading-snug text-pretty text-foreground lg:text-[1.9rem]">{row.scripture_text}</blockquote>
        <figcaption className="text-sm text-zinc-600 dark:text-zinc-300">
          <span className="font-semibold text-foreground">{row.scripture_ref}</span> <span className="text-zinc-500">({row.bible_version})</span>
        </figcaption>
      </figure>
      <hr className="border-zinc-200 dark:border-zinc-800" />
      <h1 className="font-display text-3xl leading-tight text-balance text-foreground">{row.title}</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-foreground">{s.reflection}</h2>
        <div className={prose} dangerouslySetInnerHTML={{ __html: html(row.reflection_markdown) }} />
      </section>

      {row.sermon_quotes_markdown && (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-xl text-foreground">{s.fromSermons}</h2>
          <div className={`${prose} prose-blockquote:font-display prose-blockquote:not-italic prose-blockquote:border-l-amber-300 dark:prose-blockquote:border-l-amber-800`} dangerouslySetInnerHTML={{ __html: html(row.sermon_quotes_markdown) }} />
        </section>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-display text-xl text-foreground">{s.talkTogether}</h2>
        <ol className="flex list-none flex-col gap-2.5 p-0">
          {row.discussion_questions.map((q, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-2 text-[15.5px] text-foreground">
              <span className="mt-0.5 grid h-6 w-6 place-items-center rounded-full border border-zinc-300 text-xs text-zinc-500 tabular-nums dark:border-zinc-600">{i + 1}</span>
              <span>{q}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-5 dark:border-amber-800/50 dark:bg-amber-900/10">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display flex items-center gap-2 text-xl text-foreground">
            <FlameIcon className="h-4.5 w-4.5 text-amber-700 dark:text-amber-400" />
            {s.prayerPoints}
          </h2>
          <button type="button" onClick={copyPrayer} className="rounded-md px-2 py-1 text-xs text-zinc-600 hover:bg-amber-100 dark:text-zinc-300 dark:hover:bg-amber-900/30">
            {copied ? s.copied : s.copyPrayer}
          </button>
        </div>
        {row.prayer_intro && <p className="text-[15.5px] text-foreground">{row.prayer_intro}</p>}
        <ul className="flex list-disc flex-col gap-2 pl-5 text-[15.5px] text-foreground">
          {row.prayer_points.map((p, i) => (
            <li key={i} dangerouslySetInnerHTML={{ __html: applyCitations(renderMarkdown(p)).replace(/^<p>|<\/p>\s*$/g, "") }} />
          ))}
        </ul>
      </section>

      {/* Sermons are cited inline; a References list repeated them at length, so only the reader note remains. */}
      {row.sermon_references.length > 0 && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {s.readerNote}{" "}
          <a href="https://table.branham.org/" target="_blank" rel="noopener noreferrer" className="underline">The Table</a>.
        </p>
      )}
      <CopyButton className="-ml-2 self-start" language={row.language} label={s.copyDevotion} getMarkdown={devotionMarkdown} />
    </article>
  );
}

/**
 * End-of-day call to action: the WhatsApp channel (daily devotion + feature
 * news) and, on phones, the sermon search (the header has it on sm+).
 * Outside the devotion so es/fr pages show it before "read in English".
 */
function AltarCta({ s, language }: { s: AltarStrings; language: AltarLanguage }) {
  if (!FEATURES.whatsappChannel) {
    return (
      <div className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
        <FollowUs language={language} />
        <Link
          prefetch={false}
          href={chatHref("bible")}
          className="inline-flex w-fit items-center rounded-xl bg-[var(--home-meadow)] px-3.5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#265a39]"
        >
          {SITE_NAV[language].askBible}
        </Link>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
      <div className="flex flex-col gap-1">
        <h2 className="font-display text-[1.35rem] leading-tight text-foreground">{s.ctaTitle}</h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{s.ctaBody}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={WHATSAPP_CHANNEL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-[var(--surface-base)] px-3.5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <svg className="h-[18px] w-[18px] text-emerald-700 dark:text-emerald-400" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.3Z" />
          </svg>
          {s.ctaButton}
        </a>
        <Link
          prefetch={false}
          href={chatHref("bible")}
          className="inline-flex items-center rounded-xl bg-[var(--home-meadow)] px-3.5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#265a39]"
        >
          {SITE_NAV[language].askBible}
        </Link>
      </div>
    </section>
  );
}
