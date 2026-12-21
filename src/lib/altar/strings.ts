import type { AltarLanguage } from "./types";
import { FEATURES } from "@/lib/site/site";

/** Family Altar page copy. Dates and weekday names come from Intl, not here. */
export const ALTAR_STRINGS = {
  en: {
    locale: "en-US",
    pageTitle: "Family Altar",
    metaDescription:
      "A daily family devotional from Scripture and the sermons of William Marrion Branham: a reading, questions to talk about together, and prayer points.",
    backToChat: "Chat",
    thisWeek: "This week",
    today: "Today",
    reflection: "Reflection",
    fromSermons: "From the Sermons",
    talkTogether: "Talk Together",
    prayerPoints: "Prayer Points",
    readerNote: "Read the full sermons on",
    copyPrayer: "Copy prayer points",
    copyDevotion: "Copy devotion",
    copied: "Copied",
    previousDay: "Previous day",
    nextDay: "Next day",
    notReady: "This day's devotional isn't ready yet. Check back soon.",
    emptyWeek: "This week's Family Altar is being prepared. Check back soon.",
    unavailableTitle: "",
    unavailableBody: "",
    readInEnglish: "",
    shownInEnglish: "",
    hide: "",
    chatCardLabel: "Today's Family Altar",
    share: "Share",
    shareTitle: "Share this day",
    copyLink: "Copy link",
    linkCopied: "Link copied",
    moreApps: "More apps",
    email: "Email",
    goToToday: "Go to today",
    askQuestion: "Ask a question",
    ctaTitle: "Get the Family Altar every morning",
    ctaBody: "Daily Christian growth on our WhatsApp channel: the Family Altar each morning and posts on why Christianity.",
    ctaButton: "Join the WhatsApp channel",
    shareImage: "Share as image",
    downloadImage: "Download image",
    storySize: "Status / Story",
    postSize: "Post",
    shareLinkOnly: "Share link only",
    preparingImage: "Preparing image…",
    imageFailed: "Couldn't prepare the image. Try again.",
    captionCopiedTikTok: "Caption copied. Paste it in TikTok.",
  },
  es: {
    locale: "es-ES",
    pageTitle: "Altar Familiar",
    metaDescription:
      "Un devocional familiar diario a partir de las Escrituras y los sermones de William Marrion Branham: una lectura, preguntas para conversar juntos y puntos de oración.",
    backToChat: "Chat",
    thisWeek: "Esta semana",
    today: "Hoy",
    reflection: "Reflexión",
    fromSermons: "De los Sermones",
    talkTogether: "Conversemos Juntos",
    prayerPoints: "Puntos de Oración",
    readerNote: "Lea los sermones completos en",
    copyPrayer: "Copiar puntos de oración",
    copyDevotion: "Copiar devoción",
    copied: "Copiado",
    previousDay: "Día anterior",
    nextDay: "Día siguiente",
    notReady: "El devocional de este día todavía no está listo. Vuelva pronto.",
    emptyWeek: "El Altar Familiar de esta semana se está preparando. Vuelva pronto.",
    unavailableTitle: "El Altar Familiar todavía no está disponible en español.",
    unavailableBody: "Estamos preparando las devociones en español. Mientras tanto, puede leer la de este día en inglés.",
    readInEnglish: "Leer en inglés",
    shownInEnglish: "Se muestra en inglés.",
    hide: "Ocultar",
    chatCardLabel: "Altar Familiar de hoy",
    share: "Compartir",
    shareTitle: "Compartir este día",
    copyLink: "Copiar enlace",
    linkCopied: "Enlace copiado",
    moreApps: "Más aplicaciones",
    email: "Correo",
    goToToday: "Ir a hoy",
    askQuestion: "Hacer una pregunta",
    ctaTitle: "Reciba el Altar Familiar cada mañana",
    ctaBody: "Crecimiento cristiano diario en nuestro canal de WhatsApp: el Altar Familiar cada mañana y publicaciones sobre el porqué del cristianismo.",
    ctaButton: "Unirse al canal de WhatsApp",
    shareImage: "Compartir como imagen",
    downloadImage: "Descargar imagen",
    storySize: "Estado / Historia",
    postSize: "Publicación",
    shareLinkOnly: "Compartir solo el enlace",
    preparingImage: "Preparando la imagen…",
    imageFailed: "No se pudo preparar la imagen. Inténtelo de nuevo.",
    captionCopiedTikTok: "Texto copiado. Péguelo en TikTok.",
  },
  fr: {
    locale: "fr-FR",
    pageTitle: "Autel familial",
    metaDescription:
      "Une dévotion familiale quotidienne tirée des Écritures et des sermons de William Marrion Branham : une lecture, des questions à partager et des sujets de prière.",
    backToChat: "Chat",
    thisWeek: "Cette semaine",
    today: "Aujourd’hui",
    reflection: "Réflexion",
    fromSermons: "Tiré des Sermons",
    talkTogether: "Parlons-en Ensemble",
    prayerPoints: "Sujets de Prière",
    readerNote: "Lisez les sermons complets sur",
    copyPrayer: "Copier les sujets de prière",
    copyDevotion: "Copier la méditation",
    copied: "Copié",
    previousDay: "Jour précédent",
    nextDay: "Jour suivant",
    notReady: "La dévotion de ce jour n’est pas encore prête. Revenez bientôt.",
    emptyWeek: "L’Autel familial de cette semaine est en préparation. Revenez bientôt.",
    unavailableTitle: "L’Autel familial n’est pas encore disponible en français.",
    unavailableBody: "Nous préparons les dévotions en français. En attendant, vous pouvez lire celle de ce jour en anglais.",
    readInEnglish: "Lire en anglais",
    shownInEnglish: "Affiché en anglais.",
    hide: "Masquer",
    chatCardLabel: "Autel familial du jour",
    share: "Partager",
    shareTitle: "Partager ce jour",
    copyLink: "Copier le lien",
    linkCopied: "Lien copié",
    moreApps: "Autres applications",
    email: "E-mail",
    goToToday: "Aller à aujourd’hui",
    askQuestion: "Poser une question",
    ctaTitle: "Recevez l’Autel familial chaque matin",
    ctaBody: "Grandir chaque jour dans la foi sur notre chaîne WhatsApp : l’Autel familial chaque matin et des publications sur le pourquoi du christianisme.",
    ctaButton: "Rejoindre la chaîne WhatsApp",
    shareImage: "Partager en image",
    downloadImage: "Télécharger l’image",
    storySize: "Statut / Story",
    postSize: "Publication",
    shareLinkOnly: "Partager le lien seulement",
    preparingImage: "Préparation de l’image…",
    imageFailed: "Impossible de préparer l’image. Réessayez.",
    captionCopiedTikTok: "Légende copiée. Collez-la dans TikTok.",
  },
} satisfies Record<AltarLanguage, Record<string, string>>;

export type AltarStrings = (typeof ALTAR_STRINGS)[AltarLanguage];

/** The Family Altar page; `general` = the general-audience version (/altar/r, see general.ts). */
export function altarHref(language: string, general = false): string {
  const base = language === "es" || language === "fr" ? `/${language}/altar` : "/altar";
  // Biblevangel has only the general version, at the plain /altar address.
  return general && !FEATURES.generalAltarOnly ? `${base}/r` : base;
}

/** One day's page, e.g. /altar/2026-10-12 (or /altar/r/2026-10-12) — the link people share. */
export function altarDayHref(language: string, day: string, general = false): string {
  return `${altarHref(language, general)}/${day}`;
}

/** Set by a visit to /altar/r: every Family Altar link then opens the general version (middleware). */
export const ALTAR_VIEW_COOKIE = "altar-view";

/** Link-preview and search description of the general version (no sermons in it). */
export const GENERAL_META_DESCRIPTION: Record<AltarLanguage, string> = {
  en: "A daily family devotional from Scripture: a reading, questions to talk about together, and prayer points.",
  fr: "Une dévotion familiale quotidienne tirée des Écritures : une lecture, des questions à partager et des sujets de prière.",
  es: "Un devocional familiar diario a partir de las Escrituras: una lectura, preguntas para conversar juntos y puntos de oración.",
};
