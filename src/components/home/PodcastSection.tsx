import { VideoCard } from "./VideoCard";
import { ApplePodcastsIcon, SpotifyIcon, YouTubeIcon } from "@/components/site/SocialIcons";
import { PODCAST_COPY } from "@/lib/site/podcastCopy";
import type { PodcastSection as PodcastData } from "@/lib/site/podcast";
import type { SiteLang } from "@/lib/site/siteLanguage";

/**
 * Biblevangel home page: the podcast. The show's three newest episodes (from
 * its YouTube podcast playlist, playing in place) and where to listen.
 * Rendered only when lib/site/podcast.ts has a show for this language (or
 * the English one, with a note).
 */
export function PodcastSection({ lang, podcast }: { lang: SiteLang; podcast: PodcastData }) {
  const c = PODCAST_COPY[lang];
  const { show, episodes } = podcast;
  const showCopy = PODCAST_COPY[podcast.showLang];
  const listen = [
    show.spotifyUrl && { href: show.spotifyUrl, label: "Spotify", icon: <SpotifyIcon className="h-5 w-5" /> },
    show.appleUrl && { href: show.appleUrl, label: "Apple Podcasts", icon: <ApplePodcastsIcon className="h-5 w-5" /> },
    podcast.youtubeUrl && { href: podcast.youtubeUrl, label: "YouTube", icon: <YouTubeIcon className="h-5 w-5" /> },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[];

  const lone = episodes.length === 1;
  const heading = (
    <div className="max-w-[36rem]">
      <h2 className="font-display text-[clamp(1.9rem,3.6vw,2.75rem)] leading-[1.08] font-normal tracking-[-0.015em] text-[#14211a] dark:text-[#edf0e8]">
        {showCopy.title}
      </h2>
      <p className="mt-3.5 text-[17px] leading-relaxed text-[#46524b] dark:text-zinc-300">{c.intro}</p>
      {podcast.showLang !== lang && c.inEnglish && (
        <p className="mt-2 text-[14.5px] text-zinc-600 dark:text-zinc-400">{c.inEnglish}</p>
      )}
    </div>
  );
  const buttons = listen.length > 0 && (
    <ul className="flex flex-wrap gap-2">
      {listen.map((l) => (
        <li key={l.label}>
          <a
            href={l.href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-full border border-zinc-300 bg-[var(--home-card)] px-4 text-[15px] font-medium text-foreground hover:border-foreground dark:border-zinc-600"
          >
            {l.icon}
            {l.label}
          </a>
        </li>
      ))}
    </ul>
  );
  const watchAll = podcast.youtubeUrl && (
    <a
      href={podcast.youtubeUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="self-start border-b border-zinc-400 text-[15px] text-foreground hover:border-current"
    >
      {c.watchAll}
    </a>
  );

  // Sunrise: between the dawn films and the day section, so it carries the
  // day section's opening gradient (HomePage gives that section plain day).
  return (
    <section
      id="podcast"
      className="-mt-px scroll-mt-4 bg-[linear-gradient(180deg,#5d8c66_0,#bcd6c0_150px,var(--home-day)_430px)] pt-24 pb-16 md:pt-28 dark:bg-[linear-gradient(180deg,#1f4130_0,#1b2c22_200px,var(--home-day)_430px)]"
    >
      <div className="mx-auto max-w-[72rem] px-4 sm:px-6">
        {lone ? (
          /* One episode: beside the heading on wider screens, not alone under it */
          <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_18rem] md:items-center md:gap-14 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-24">
            <div className="flex flex-col items-start gap-7">
              {heading}
              {buttons}
            </div>
            <div className="flex w-full max-w-[24rem] flex-col gap-5 md:max-w-none">
              <VideoCard id={episodes[0].id} title={episodes[0].title} square />
              {watchAll}
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-6">
              {heading}
              {buttons}
            </div>
            {episodes.length > 0 && (
              <>
                <h3 className="mt-12 text-[15px] font-medium text-zinc-600 dark:text-zinc-400">{c.latest}</h3>
                <div className="mt-4 grid max-w-[420px] gap-6 md:max-w-none md:grid-cols-3">
                  {episodes.map((e) => (
                    <VideoCard key={e.id} id={e.id} title={e.title} square />
                  ))}
                </div>
                {watchAll && <div className="mt-6">{watchAll}</div>}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
