/**
 * Copy for the links page (/links, /es/links, /fr/links): the address in the
 * social media bios, in place of Linktree. Paths follow the home page's
 * order: the nature series and the films for anyone, then the Bible
 * (ready answers before Bible search), then the sermons. Spanish
 * uses "usted".
 */

import { POSITIONING } from "./positioning";
import { SITE_NAME } from "./site";

export type LinksLang = "en" | "es" | "fr";

export interface LinksCopy {
  metaTitle: string;
  tagline: string;
  channelButton: string;
  channelNote: string;
  todayLabel: string;
  openDevotion: string;
  preparing: string;
  natureTitle: string;
  natureNote: (questions: number) => string;
  bibleTitle: string;
  bibleNote: string;
  faqTitle: string;
  faqNote: string;
  videosTitle: string;
  videosNote: string;
  sermonsTitle: string;
  sermonsNote: string;
  followUs: string;
  about: string;
  contact: string;
}

export const LINKS_COPY: Record<LinksLang, LinksCopy> = {
  en: {
    metaTitle: `${SITE_NAME}: links`,
    tagline: POSITIONING.en.short,
    channelButton: "Join the WhatsApp channel",
    channelNote: "Daily Christian growth, and posts on why Christianity",
    todayLabel: "Today’s Family Altar",
    openDevotion: "Open today’s devotion",
    preparing: "Today’s devotion is being prepared.",
    natureTitle: "Christianity Seen in Nature",
    natureNote: (n) => `What creation shows about God, in ${n} questions`,
    bibleTitle: "Ask the Bible",
    bibleNote: "Get answers straight from Scripture",
    faqTitle: "Bible Questions Answered",
    faqNote: "Clear, Scripture-based answers to questions people often ask",
    videosTitle: "Stories from creation",
    videosNote: "Short films on what nature shows about God",
    sermonsTitle: "Search the sermons",
    sermonsNote: "Get answers from Brother Branham’s sermons, every quote cited",
    followUs: "Follow us",
    about: `About ${SITE_NAME}`,
    contact: "Contact us",
  },
  es: {
    metaTitle: `${SITE_NAME}: enlaces`,
    tagline: POSITIONING.es.short,
    channelButton: "Unirse al canal de WhatsApp",
    channelNote: "Crecimiento cristiano diario y publicaciones sobre el porqué del cristianismo",
    todayLabel: "Altar Familiar de hoy",
    openDevotion: "Abrir el devocional de hoy",
    preparing: "El devocional de hoy se está preparando.",
    natureTitle: "El cristianismo visto en la naturaleza",
    natureNote: (n) => `Lo que la creación muestra acerca de Dios, en ${n} preguntas`,
    bibleTitle: "Preguntar a la Biblia",
    bibleNote: "Reciba respuestas tomadas directamente de las Escrituras",
    faqTitle: "Preguntas bíblicas respondidas",
    faqNote: "Respuestas claras, basadas en las Escrituras, a preguntas frecuentes",
    videosTitle: "Historias de la creación",
    videosNote: "Videos breves sobre lo que la naturaleza muestra acerca de Dios",
    sermonsTitle: "Buscar en los sermones",
    sermonsNote: "Respuestas de los sermones del Hermano Branham, con cada cita indicada",
    followUs: "Síganos",
    about: `Acerca de ${SITE_NAME}`,
    contact: "Contáctenos",
  },
  fr: {
    metaTitle: `${SITE_NAME} : liens`,
    tagline: POSITIONING.fr.short,
    channelButton: "Rejoindre la chaîne WhatsApp",
    channelNote: "Grandir chaque jour dans la foi, et des publications sur le pourquoi du christianisme",
    todayLabel: "L’Autel familial du jour",
    openDevotion: "Ouvrir la méditation du jour",
    preparing: "La méditation du jour est en préparation.",
    natureTitle: "Le christianisme vu dans la nature",
    natureNote: (n) => `Ce que la création montre de Dieu, en ${n} questions`,
    bibleTitle: "Interroger la Bible",
    bibleNote: "Des réponses tirées directement des Écritures",
    faqTitle: "Questions bibliques",
    faqNote: "Des réponses claires, fondées sur les Écritures, aux questions qu’on se pose souvent",
    videosTitle: "Histoires de la création",
    videosNote: "De courts films sur ce que la nature montre de Dieu",
    sermonsTitle: "Rechercher dans les sermons",
    sermonsNote: "Des réponses tirées des sermons de Frère Branham, chaque citation indiquée",
    followUs: "Suivez-nous",
    about: `À propos de ${SITE_NAME}`,
    contact: "Nous contacter",
  },
};

export function linksHref(lang: string): string {
  return lang === "es" || lang === "fr" ? `/${lang}/links` : "/links";
}
