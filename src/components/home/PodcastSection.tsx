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

  return (
    <section id="podcast" className="scroll-mt-4 bg-[var(--home-day)] pb-24">
      <div className="mx-auto max-w-[72rem] px-4 sm:px-6">
        <div className="border-t border-[var(--home-line)] pt-14">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div className="max-w-[36rem]">
              <h2 className="font-display text-[clamp(1.9rem,3.6vw,2.75rem)] leading-[1.08] font-normal tracking-[-0.015em] text-[#14211a] dark:text-[#edf0e8]">
                {showCopy.title}
              </h2>
              <p className="mt-3.5 text-[17px] leading-relaxed text-[#46524b] dark:text-zinc-300">{c.intro}</p>
              {podcast.showLang !== lang && c.inEnglish && (
                <p className="mt-2 text-[14.5px] text-zinc-500 dark:text-zinc-400">{c.inEnglish}</p>
              )}
            </div>
            {listen.length > 0 && (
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
            )}
          </div>

          {episodes.length > 0 && (
            <>
              <h3 className="mt-12 text-[15px] font-medium text-zinc-500 dark:text-zinc-400">{c.latest}</h3>
              <div className="mt-4 grid max-w-[420px] gap-6 md:max-w-none md:grid-cols-3">
                {episodes.map((e) => (
                  <VideoCard key={e.id} id={e.id} title={e.title} square />
                ))}
              </div>
              {podcast.youtubeUrl && (
                <a
                  href={podcast.youtubeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-6 inline-block border-b border-zinc-400 text-[15px] text-foreground hover:border-current"
                >
                  {c.watchAll}
                </a>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
