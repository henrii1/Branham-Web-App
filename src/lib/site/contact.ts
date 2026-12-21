/**
 * Biblevangel's contact page (/contact, /fr/contact, /es/contact). The site
 * shows no email address: messages go through this form. Spanish uses "usted".
 */

import type { SiteLang } from "./siteLanguage";

export interface ContactCopy {
  metaTitle: string;
  metaDescription: string;
  title: string;
  lede: string;
  name: string;
  email: string;
  emailNote: string;
  message: string;
  messagePlaceholder: string;
  send: string;
  sending: string;
  sentTitle: string;
  sentBody: string;
  sendAnother: string;
  errorInvalid: string;
  errorCaptcha: string;
  errorRate: string;
  errorGeneric: string;
  churchNote: string;
}

export const CONTACT_COPY: Record<SiteLang, ContactCopy> = {
  en: {
    metaTitle: "Contact us",
    metaDescription: "Write to us: a question about the Bible, looking for a church near you, or anything about the site.",
    title: "Contact us",
    lede: "A question about the Bible, looking for a church near you, or something about the site? Write to us and we’ll answer by email.",
    name: "Your name",
    email: "Your email",
    emailNote: "We use it only to answer you.",
    message: "Your message",
    messagePlaceholder: "Write your message…",
    send: "Send message",
    sending: "Sending…",
    sentTitle: "Message sent",
    sentBody: "Thank you for writing. We’ll answer you by email.",
    sendAnother: "Send another message",
    errorInvalid: "Please fill in your name, a valid email and your message.",
    errorCaptcha: "The spam check didn’t pass. Please try again.",
    errorRate: "You’ve sent several messages already. Please try again in an hour.",
    errorGeneric: "Your message couldn’t be sent. Please try again in a few minutes.",
    churchNote: "For personal or spiritual matters, please also talk to a pastor or someone you trust.",
  },
  fr: {
    metaTitle: "Nous contacter",
    metaDescription: "Écrivez-nous : une question sur la Bible, la recherche d’une église près de chez vous, ou tout ce qui concerne le site.",
    title: "Nous contacter",
    lede: "Une question sur la Bible, vous cherchez une église près de chez vous, ou quelque chose au sujet du site ? Écrivez-nous et nous vous répondrons par e-mail.",
    name: "Votre nom",
    email: "Votre e-mail",
    emailNote: "Il sert uniquement à vous répondre.",
    message: "Votre message",
    messagePlaceholder: "Écrivez votre message…",
    send: "Envoyer le message",
    sending: "Envoi…",
    sentTitle: "Message envoyé",
    sentBody: "Merci de nous avoir écrit. Nous vous répondrons par e-mail.",
    sendAnother: "Envoyer un autre message",
    errorInvalid: "Veuillez indiquer votre nom, un e-mail valide et votre message.",
    errorCaptcha: "La vérification anti-spam n’a pas abouti. Veuillez réessayer.",
    errorRate: "Vous avez déjà envoyé plusieurs messages. Veuillez réessayer dans une heure.",
    errorGeneric: "Votre message n’a pas pu être envoyé. Veuillez réessayer dans quelques minutes.",
    churchNote: "Pour les questions personnelles ou spirituelles, parlez aussi à un pasteur ou à une personne de confiance.",
  },
  es: {
    metaTitle: "Contáctenos",
    metaDescription: "Escríbanos: una pregunta sobre la Biblia, si busca una iglesia cerca de usted, o cualquier cosa sobre el sitio.",
    title: "Contáctenos",
    lede: "¿Una pregunta sobre la Biblia, busca una iglesia cerca de usted, o algo sobre el sitio? Escríbanos y le responderemos por correo electrónico.",
    name: "Su nombre",
    email: "Su correo electrónico",
    emailNote: "Solo lo usamos para responderle.",
    message: "Su mensaje",
    messagePlaceholder: "Escriba su mensaje…",
    send: "Enviar mensaje",
    sending: "Enviando…",
    sentTitle: "Mensaje enviado",
    sentBody: "Gracias por escribirnos. Le responderemos por correo electrónico.",
    sendAnother: "Enviar otro mensaje",
    errorInvalid: "Indique su nombre, un correo electrónico válido y su mensaje.",
    errorCaptcha: "La verificación contra el spam no se completó. Inténtelo de nuevo.",
    errorRate: "Ya ha enviado varios mensajes. Inténtelo de nuevo dentro de una hora.",
    errorGeneric: "No se pudo enviar su mensaje. Inténtelo de nuevo en unos minutos.",
    churchNote: "Para asuntos personales o espirituales, hable también con un pastor o con alguien de confianza.",
  },
};
