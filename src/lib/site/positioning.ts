/**
 * How each site describes itself, everywhere. BranhamSermons.ai: the
 * sermons, then the Bible. Biblevangel: anyone whatever they believe (the
 * nature series), then Christians studying the Bible. `short` is the tagline
 * (links page, link-preview image); `medium` fits Google's ~155-character
 * description. The long form is the About page lead.
 */
import { IS_BIBLEVANGEL } from "./site";

const BRANHAM_POSITIONING = {
  en: {
    short: "Search the sermons. Study the Bible. Grow every day.",
    medium:
      "Search the sermons of William Branham and study the Bible with answers drawn from Scripture, with a daily family devotion. Every answer is cited.",
  },
  es: {
    short: "Busque en los sermones. Estudie la Biblia. Crezca cada día.",
    medium:
      "Busque en los sermones de William Branham y estudie la Biblia con respuestas tomadas de las Escrituras, con un devocional familiar diario. Todo citado.",
  },
  fr: {
    short: "Cherchez dans les sermons. Étudiez la Bible. Grandissez chaque jour.",
    medium:
      "Cherchez dans les sermons de William Branham et étudiez la Bible avec des réponses tirées des Écritures, avec une méditation familiale chaque jour. Tout est cité.",
  },
};

/** Biblevangel: the same order without the sermons; a daily devotion in their place. */
const BIBLEVANGEL_POSITIONING: typeof BRANHAM_POSITIONING = {
  en: {
    short: "See God in creation. Study the Bible. Grow every day.",
    medium:
      "Explore what creation shows about God, study the Bible with answers drawn from Scripture, and grow with a daily family devotion. Every answer is cited.",
  },
  es: {
    short: "Vea a Dios en la creación. Estudie la Biblia. Crezca cada día.",
    medium:
      "Descubra lo que la creación muestra acerca de Dios, estudie la Biblia con respuestas tomadas de las Escrituras y crezca con un devocional familiar diario.",
  },
  fr: {
    short: "Voyez Dieu dans la création. Étudiez la Bible. Grandissez chaque jour.",
    medium:
      "Découvrez ce que la création montre de Dieu, étudiez la Bible avec des réponses tirées des Écritures et grandissez avec une méditation familiale chaque jour.",
  },
};

export const POSITIONING = IS_BIBLEVANGEL ? BIBLEVANGEL_POSITIONING : BRANHAM_POSITIONING;

/** The site's page title (home and chat). */
export const SITE_TITLE = IS_BIBLEVANGEL
  ? "Biblevangel: See God in Creation, Study the Bible, Grow Every Day"
  : "BranhamSermons.ai: Search the Sermons, Study the Bible";
