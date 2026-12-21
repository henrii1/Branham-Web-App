/**
 * Biblevangel's call to action, in place of the WhatsApp channel (which stays
 * with BranhamSermons.ai): follow the socials. Used on the home page, the
 * links page, the end of the nature series, the Family Altar and About.
 * Spanish uses "usted".
 */

import type { SiteLang } from "./siteLanguage";

export interface FollowCopy {
  title: string;
  body: string;
  /** Short form, for the menu and the links page. */
  note: string;
  label: string;
}

export const FOLLOW_COPY: Record<SiteLang, FollowCopy> = {
  en: {
    title: "Follow us",
    body: "Short films on what creation shows about God, and Bible answers to share. New every week on YouTube, TikTok, Instagram and Facebook.",
    note: "New films and Bible answers every week",
    label: "Follow us",
  },
  fr: {
    title: "Suivez-nous",
    body: "De courts films sur ce que la création montre de Dieu, et des réponses bibliques à partager. Du nouveau chaque semaine sur YouTube, TikTok, Instagram et Facebook.",
    note: "De nouveaux films et des réponses bibliques chaque semaine",
    label: "Suivez-nous",
  },
  es: {
    title: "Síganos",
    body: "Videos breves sobre lo que la creación muestra acerca de Dios, y respuestas bíblicas para compartir. Novedades cada semana en YouTube, TikTok, Instagram y Facebook.",
    note: "Nuevos videos y respuestas bíblicas cada semana",
    label: "Síganos",
  },
};
