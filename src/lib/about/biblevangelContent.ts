/**
 * Biblevangel's About page (en/fr/es). Same shape as BranhamSermons.ai's
 * (content.ts) so one component renders both: no sermons, no WhatsApp
 * channel, no email address (contact page), and a Bible verse as the
 * "nothing to take on trust" example. Spanish uses "usted".
 */
import type { AboutContent, AboutLang } from "./content";

export const BIBLEVANGEL_ABOUT: Record<AboutLang, AboutContent> = {
  en: {
    metaTitle: "About Biblevangel",
    metaDescription:
      "Explore what creation shows about God, study the Bible with answers drawn from Scripture, and grow with a daily family devotion. Every answer is cited.",
    askQuestion: "Ask the Bible",
    title: "About Biblevangel",
    leadIntro: "Biblevangel is a free place to see what creation shows about God and to study the Bible.",
    lead:
      "Whatever you believe, start with Christianity Seen in Nature, a series that looks at what creation shows about God. If you follow Christ, ask anything about the Bible and get answers that let Scripture interpret Scripture, and open the Family Altar each day for a short devotion to share at home. Every answer shows the verses it rests on, so you can check it for yourself.",
    availableIn: "Available in",
    alsoKnownAs: "",
    pathsHeading: "Where to start",
    paths: [
      {
        label: "Exploring faith",
        body: "Whatever you believe, Christianity Seen in Nature looks at what creation shows about God, one question at a time. It starts from nature, not from the Bible.",
        links: [{ label: "Start the series", href: "/faq/nature" }],
      },
      {
        label: "Studying the Bible",
        body: "Start with the Bible questions already answered, open the Family Altar each day for a short devotion to share at home, and ask the Bible about any passage or subject: the answers let Scripture interpret Scripture.",
        links: [
          { label: "Bible Questions", href: "/faq/bible" },
          { label: "Family Altar", href: "/altar" },
          { label: "Ask the Bible", href: "/chat?mode=bible" },
        ],
      },
    ],
    trustHeading: "Nothing to take on trust",
    principle: "Every answer shows the verses it rests on.",
    example: {
      question: "Is Jesus God?",
      quote: "In the beginning was the Word, and the Word was with God, and the Word was God.",
      citation: "John 1:1 (KJV)",
      evidenceLabel: "",
      caption: "Every verse is cited, so you can open your Bible and read it in context.",
    },
    isntHeading: "What it isn’t",
    isntChurch: {
      heading: "A church or a pastor",
      body: "For personal or spiritual matters, talk to a pastor or someone you trust. If you’re looking for a church, write to us and we’ll help you find one.",
    },
    isntTable: {
      heading: "A replacement for your Bible",
      body: "The answers point you to the verses. Read them in your own Bible, in their context.",
      linkLabel: "",
    },
    connectHeading: "Stay connected",
    connectBody: "Short films on what creation shows about God, and Bible answers to share. New every week.",
    connectButton: "Write to us",
    emailLead: "Questions, or looking for a church?",
  },

  fr: {
    metaTitle: "À propos de Biblevangel",
    metaDescription:
      "Découvrez ce que la création montre de Dieu, étudiez la Bible avec des réponses tirées des Écritures et grandissez avec une méditation familiale chaque jour.",
    askQuestion: "Interroger la Bible",
    title: "À propos de Biblevangel",
    leadIntro: "Biblevangel est un lieu gratuit pour voir ce que la création montre de Dieu et pour étudier la Bible.",
    lead:
      "Quoi que vous croyiez, commencez par Le christianisme vu dans la nature, une série qui regarde ce que la création montre de Dieu. Si vous suivez Christ, posez n’importe quelle question sur la Bible et recevez des réponses où l’Écriture explique l’Écriture, et ouvrez chaque jour l’Autel familial pour une courte méditation à partager à la maison. Chaque réponse montre les versets sur lesquels elle repose, pour que vous puissiez vérifier par vous-même.",
    availableIn: "Disponible en",
    alsoKnownAs: "",
    pathsHeading: "Par où commencer",
    paths: [
      {
        label: "Découvrir la foi",
        body: "Quoi que vous croyiez, Le christianisme vu dans la nature regarde ce que la création montre de Dieu, une question à la fois. La série part de la nature, pas de la Bible.",
        links: [{ label: "Commencer la série", href: "/fr/faq/nature" }],
      },
      {
        label: "Étudier la Bible",
        body: "Commencez par les questions bibliques déjà répondues, ouvrez chaque jour l’Autel familial pour une courte méditation à partager à la maison, et interrogez la Bible sur n’importe quel passage ou sujet : les réponses laissent l’Écriture expliquer l’Écriture.",
        links: [
          { label: "Questions bibliques", href: "/fr/faq/bible" },
          { label: "Autel familial", href: "/fr/altar" },
          { label: "Interroger la Bible", href: "/chat?mode=bible" },
        ],
      },
    ],
    trustHeading: "Rien à croire sur parole",
    principle: "Chaque réponse montre les versets sur lesquels elle repose.",
    example: {
      question: "Jésus est-il Dieu ?",
      quote: "Au commencement était la Parole, et la Parole était avec Dieu, et la Parole était Dieu.",
      citation: "Jean 1:1 (LSG)",
      evidenceLabel: "",
      caption: "Chaque verset est indiqué, pour que vous puissiez ouvrir votre Bible et le lire dans son contexte.",
    },
    isntHeading: "Ce que ce n’est pas",
    isntChurch: {
      heading: "Une église ou un pasteur",
      body: "Pour les questions personnelles ou spirituelles, parlez à un pasteur ou à une personne de confiance. Si vous cherchez une église, écrivez-nous et nous vous aiderons à en trouver une.",
    },
    isntTable: {
      heading: "Un substitut de votre Bible",
      body: "Les réponses vous renvoient aux versets. Lisez-les dans votre propre Bible, dans leur contexte.",
      linkLabel: "",
    },
    connectHeading: "Restons en contact",
    connectBody: "De courts films sur ce que la création montre de Dieu, et des réponses bibliques à partager. Du nouveau chaque semaine.",
    connectButton: "Nous écrire",
    emailLead: "Une question, ou vous cherchez une église ?",
  },

  es: {
    metaTitle: "Acerca de Biblevangel",
    metaDescription:
      "Descubra lo que la creación muestra acerca de Dios, estudie la Biblia con respuestas tomadas de las Escrituras y crezca con un devocional familiar diario.",
    askQuestion: "Preguntar a la Biblia",
    title: "Acerca de Biblevangel",
    leadIntro: "Biblevangel es un lugar gratuito para ver lo que la creación muestra acerca de Dios y para estudiar la Biblia.",
    lead:
      "Crea lo que crea, empiece con El cristianismo visto en la naturaleza, una serie que mira lo que la creación muestra acerca de Dios. Si usted sigue a Cristo, pregunte lo que quiera sobre la Biblia y reciba respuestas en las que la Escritura interpreta la Escritura, y abra cada día el Altar Familiar para un breve devocional que compartir en casa. Cada respuesta muestra los versículos en los que se apoya, para que usted pueda comprobarlo por sí mismo.",
    availableIn: "Disponible en",
    alsoKnownAs: "",
    pathsHeading: "Por dónde empezar",
    paths: [
      {
        label: "Conocer la fe",
        body: "Crea lo que crea, El cristianismo visto en la naturaleza mira lo que la creación muestra acerca de Dios, una pregunta a la vez. Parte de la naturaleza, no de la Biblia.",
        links: [{ label: "Empezar la serie", href: "/es/faq/nature" }],
      },
      {
        label: "Estudiar la Biblia",
        body: "Empiece con las preguntas bíblicas ya respondidas, abra cada día el Altar Familiar para un breve devocional que compartir en casa, y pregunte a la Biblia sobre cualquier pasaje o tema: las respuestas dejan que la Escritura interprete la Escritura.",
        links: [
          { label: "Preguntas bíblicas", href: "/es/faq/bible" },
          { label: "Altar Familiar", href: "/es/altar" },
          { label: "Preguntar a la Biblia", href: "/chat?mode=bible" },
        ],
      },
    ],
    trustHeading: "Nada que creer a ciegas",
    principle: "Cada respuesta muestra los versículos en los que se apoya.",
    example: {
      question: "¿Es Jesús Dios?",
      quote: "En el principio era el Verbo, y el Verbo era con Dios, y el Verbo era Dios.",
      citation: "Juan 1:1 (RV1909)",
      evidenceLabel: "",
      caption: "Cada versículo está indicado, para que usted pueda abrir su Biblia y leerlo en su contexto.",
    },
    isntHeading: "Lo que no es",
    isntChurch: {
      heading: "Una iglesia o un pastor",
      body: "Para asuntos personales o espirituales, hable con un pastor o con alguien de confianza. Si busca una iglesia, escríbanos y le ayudaremos a encontrar una.",
    },
    isntTable: {
      heading: "Un sustituto de su Biblia",
      body: "Las respuestas le remiten a los versículos. Léalos en su propia Biblia, en su contexto.",
      linkLabel: "",
    },
    connectHeading: "Sigamos en contacto",
    connectBody: "Videos breves sobre lo que la creación muestra acerca de Dios, y respuestas bíblicas para compartir. Novedades cada semana.",
    connectButton: "Escríbanos",
    emailLead: "¿Una pregunta, o busca una iglesia?",
  },
};
