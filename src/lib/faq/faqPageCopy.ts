// The FAQ list page's description (meta + subtitle), per site. BranhamSermons.ai's
// FAQ holds the Bible and doctrinal questions; Biblevangel's the nature series and
// the Bible questions, so neither mentions what the other site carries.
import { IS_BIBLEVANGEL } from "@/lib/site/site";

const BRANHAM = {
  en: "Prepared answers to the questions people ask about the Bible and the teachings of William Marrion Branham, drawn from the Scriptures and his own sermons.",
  es: "Respuestas preparadas a las preguntas que la gente hace sobre la Biblia y las enseñanzas de William Marrion Branham, tomadas de las Escrituras y de sus propios sermones.",
  fr: "Des réponses préparées aux questions que l’on se pose sur la Bible et les enseignements de William Marrion Branham, tirées des Écritures et de ses propres sermons.",
};

const BIBLEVANGEL = {
  en: "Prepared answers to the questions people ask about God and the Bible, drawn from creation and the Scriptures.",
  es: "Respuestas preparadas a las preguntas que la gente hace sobre Dios y la Biblia, tomadas de la creación y de las Escrituras.",
  fr: "Des réponses préparées aux questions que l’on se pose sur Dieu et la Bible, tirées de la création et des Écritures.",
};

export const FAQ_PAGE_DESCRIPTION: Record<"en" | "es" | "fr", string> = IS_BIBLEVANGEL ? BIBLEVANGEL : BRANHAM;
