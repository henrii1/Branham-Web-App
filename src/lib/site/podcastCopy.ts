/** The podcast section's text (Biblevangel home page and links page). */
import type { SiteLang } from "./siteLanguage";

export interface PodcastCopy {
  title: string;
  intro: string;
  latest: string;
  /** Shown when the page's language has no show yet and the English one is listed. */
  inEnglish: string;
  watchAll: string;
  /** The links page row. */
  linkLabel: string;
  linkNote: string;
}

export const PODCAST_COPY: Record<SiteLang, PodcastCopy> = {
  en: {
    title: "The Biblevangel Podcast",
    intro: "Honest conversations about God, creation and the Bible. Listen on Spotify or Apple Podcasts, or watch on YouTube.",
    latest: "Latest episodes",
    inEnglish: "",
    watchAll: "All episodes on YouTube",
    linkLabel: "The Biblevangel Podcast",
    linkNote: "Listen or watch the latest episodes",
  },
  fr: {
    title: "Le podcast Biblevangel",
    intro: "Des conversations sincères sur Dieu, la création et la Bible. À écouter sur Spotify ou Apple Podcasts, ou à regarder sur YouTube.",
    latest: "Derniers épisodes",
    inEnglish: "Pour l’instant en anglais : les épisodes en français arrivent en 2027.",
    watchAll: "Tous les épisodes sur YouTube",
    linkLabel: "Le podcast Biblevangel",
    linkNote: "Écoutez ou regardez les derniers épisodes",
  },
  es: {
    title: "El pódcast de Biblevangel",
    intro: "Conversaciones sinceras sobre Dios, la creación y la Biblia. Escúchelo en Spotify o Apple Podcasts, o véalo en YouTube.",
    latest: "Últimos episodios",
    inEnglish: "Por ahora en inglés.",
    watchAll: "Todos los episodios en YouTube",
    linkLabel: "El pódcast de Biblevangel",
    linkNote: "Escuche o vea los últimos episodios",
  },
};
