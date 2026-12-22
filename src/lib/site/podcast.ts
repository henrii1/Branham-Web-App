/**
 * Biblevangel's podcast. Server only (fetchPodcast).
 *
 * One show per language. The episodes on the site come from the show's
 * YouTube podcast playlist (its public feed: the 15 most recently added),
 * newest first, three at a time; Spotify and Apple Podcasts are links.
 * Fill in a language's ids once the show exists; until a language has
 * anything filled in, the home page has no podcast section for it, except
 * that French and Spanish pages fall back to the English show with a note.
 * Never throws.
 */

import { parseYouTubeFeed, type YouTubeVideo } from "./youtube";
import type { SiteLang } from "./siteLanguage";

export interface PodcastShow {
  /** From the playlist's address: youtube.com/playlist?list=PL… */
  youtubePlaylistId: string;
  /** The show page on Spotify (open.spotify.com/show/…). */
  spotifyUrl: string;
  /** The show page on Apple Podcasts (podcasts.apple.com/…). */
  appleUrl: string;
}

const EMPTY: PodcastShow = { youtubePlaylistId: "", spotifyUrl: "", appleUrl: "" };

export const PODCASTS: Record<SiteLang, PodcastShow> = {
  en: {
    youtubePlaylistId: "PLF3m1F-RK28A",
    spotifyUrl: "https://open.spotify.com/show/4npUqTmSqZu5atuLrTDRmH",
    appleUrl: "https://podcasts.apple.com/us/podcast/the-biblevangel-podcast/id6850872690",
  },
  fr: { ...EMPTY }, // French show: from 2027.
  es: { ...EMPTY },
};

export const PODCAST_EPISODE_COUNT = 3;
const REVALIDATE = 3600;

export interface PodcastSection {
  show: PodcastShow;
  /** The show's language: differs from the page's when it falls back to English. */
  showLang: SiteLang;
  episodes: YouTubeVideo[];
  youtubeUrl: string;
}

const hasAnything = (s: PodcastShow) => Boolean(s.youtubePlaylistId || s.spotifyUrl || s.appleUrl);

async function playlistEpisodes(playlistId: string): Promise<YouTubeVideo[]> {
  if (!playlistId) return [];
  try {
    const res = await fetch(`https://www.youtube.com/feeds/videos.xml?playlist_id=${encodeURIComponent(playlistId)}`, {
      next: { revalidate: REVALIDATE },
    });
    if (!res.ok) return [];
    const all = parseYouTubeFeed(await res.text());
    return all.sort((a, b) => b.published.localeCompare(a.published)).slice(0, PODCAST_EPISODE_COUNT);
  } catch {
    return [];
  }
}

/** Whether a page in this language has a podcast to show (its own, or the English one). No fetch. */
export function hasPodcast(lang: SiteLang): boolean {
  return hasAnything(PODCASTS[lang]) || hasAnything(PODCASTS.en);
}

/** The podcast section for a page language, or null when there's no show to show yet. */
export async function fetchPodcast(lang: SiteLang): Promise<PodcastSection | null> {
  const showLang: SiteLang = hasAnything(PODCASTS[lang]) ? lang : "en";
  const show = PODCASTS[showLang];
  if (!hasAnything(show)) return null;
  const episodes = await playlistEpisodes(show.youtubePlaylistId);
  if (!episodes.length && !show.spotifyUrl && !show.appleUrl) return null;
  return {
    show,
    showLang,
    episodes,
    youtubeUrl: show.youtubePlaylistId ? `https://www.youtube.com/playlist?list=${show.youtubePlaylistId}` : "",
  };
}
