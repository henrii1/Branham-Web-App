/**
 * The general-audience Family Altar (/altar/r): the same devotional for
 * readers who don't know Brother Branham. Built from the stored row at render
 * time, so the database and the Model API are unchanged:
 *  - his name in the reflection, questions and prayer becomes a phrase like
 *    "a man of God" (first mention of the day) and "the same preacher"
 *    (every later one), so a day still reads as one person; the pair rotates
 *    by day, so the readings don't always point to the same figure;
 *  - sermon citations ("Evidence: [TITLE — 57-0614: ¶36]") are removed;
 *  - the sermon quotes and references are dropped (they are his own words).
 * Pure module: used by the server pages, never ships the original text.
 */
import type { AltarLanguage, FamilyAltarDay } from "./types";

/** [first mention, later mentions] per language, one pair per day in turn. */
export const GENERAL_NAMES: Record<AltarLanguage, [string, string][]> = {
  en: [
    ["a man of God", "the same preacher"],
    ["an evangelist", "the same evangelist"],
    ["a preacher", "the same preacher"],
    ["a minister of the gospel", "the same minister"],
    ["a servant of God", "the same servant of God"],
  ],
  fr: [
    ["un homme de Dieu", "ce même prédicateur"],
    ["un évangéliste", "ce même évangéliste"],
    ["un prédicateur", "ce même prédicateur"],
    ["un ministre de l’Évangile", "ce même ministre"],
    ["un serviteur de Dieu", "ce même serviteur de Dieu"],
  ],
  es: [
    ["un hombre de Dios", "el mismo predicador"],
    ["un evangelista", "el mismo evangelista"],
    ["un predicador", "el mismo predicador"],
    ["un ministro del Evangelio", "el mismo ministro"],
    ["un siervo de Dios", "el mismo siervo de Dios"],
  ],
};

/** The pair used on a day: the days since 1970 walk through the list. */
export function namesForDay(language: AltarLanguage, day: string): [string, string] {
  const list = GENERAL_NAMES[language];
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  return list[((n % list.length) + list.length) % list.length];
}

// "Bro Branham", "Bro. Branham", "Brother Branham", "Frère Branham",
// "Hermano Branham", "Hno. Branham", "William (Marrion) Branham", or the bare
// surname; an article or contraction just before it is taken too, so it can be
// rewritten with the phrase's own article.
const NAME_RE =
  /(\b(?:le|du|au|el|del|al|que|lorsque|puisque|de)\s+|\b(?:d|qu|lorsqu|puisqu)['’])?(?:\b(?:Bro\.?|Brother|Fr[èe]re|Fr\.|Hermano|Hno\.?)\s+|\bWilliam\s+(?:Marrion\s+)?)?\bBranham\b(['’]s)?/gi;

// Sermon citations: an optional "Evidence:" label (en/fr/es) and one or more
// [TITLE — 57-0614: ¶36] brackets.
const EVIDENCE_LABEL = String.raw`(?:Evidence|Preuves?|Evidencias?|Pruebas?)\s*:`;
const CITATION = String.raw`\[[^\]\n]*?\d{2}-\d{4}[^\]\n]*\]`;
const CITATIONS_RE = new RegExp(String.raw`\s*(?:${EVIDENCE_LABEL}\s*)?${CITATION}(?:\s*[,;]?\s*${CITATION})*`, "gi");
const LONE_LABEL_RE = new RegExp(String.raw`\s*${EVIDENCE_LABEL}\s*(?=$|\n)`, "gi");

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function atSentenceStart(before: string): boolean {
  return /(^|[.!?…]\s+|[.!?…]["”»]\s+|\n\s*(?:[-*>]\s*|\d+[.)]\s*)?|^\s*[-*>]\s*|[“"«¿¡]\s*)$/.test(before);
}

/** The phrase in place of the name, with the article/contraction before it folded in. */
function phrase(language: AltarLanguage, lead: string | undefined, said: string, possessive: boolean): string {
  const word = (lead ?? "").trim().toLowerCase().replace(/['’]$/, "");
  let out = said;
  if (language === "fr") {
    const prep = { du: "de", au: "à", de: "de", d: "de", que: "que", qu: "que", lorsque: "lorsque", lorsqu: "lorsque", puisque: "puisque", puisqu: "puisque" }[word];
    if (prep) out = /^un\b/.test(said) && ["de", "que", "lorsque", "puisque"].includes(prep) ? `${prep.slice(0, -1)}’${said}` : `${prep} ${said}`;
  } else if (language === "es") {
    const prep = { del: "de", al: "a", de: "de" }[word];
    if (prep) out = /^el\b/.test(said) ? `${prep === "de" ? "del" : "al"}${said.slice(2)}` : `${prep} ${said}`;
  } else if (word && word !== "le" && word !== "el") {
    out = `${lead!.trim()} ${said}`;
  }
  if (possessive) out += "’s";
  return out;
}

/** Rewrites every mention in the texts of one day, in reading order. */
function renameAll(language: AltarLanguage, day: string, texts: string[]): string[] {
  const [first, later] = namesForDay(language, day);
  let named = false;
  return texts.map((text) =>
    text.replace(NAME_RE, (match, lead: string | undefined, possessive: string | undefined, offset: number, whole: string) => {
      // keep a leading "de"/"que" etc. that isn't part of the name's own grammar
      const said = named ? later : first;
      named = true;
      let out = phrase(language, lead, said, Boolean(possessive) && language === "en");
      const before = whole.slice(0, offset);
      if (atSentenceStart(before)) out = capitalize(out);
      return out;
    }),
  );
}

function tidy(text: string): string {
  return text
    .replace(CITATIONS_RE, "")
    .replace(LONE_LABEL_RE, "")
    .replace(/[ \t]+([.,])(?=\s|$)/g, "$1") // "word ." → "word." (French keeps its space before : ; ! ?)
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

/** The general-audience copy of a day. */
export function generalAltarRow(row: FamilyAltarDay): FamilyAltarDay {
  const reflection = tidy(row.reflection_markdown ?? "");
  const q = row.discussion_questions.map(tidy);
  const p = row.prayer_points.map(tidy);
  const intro = tidy(row.prayer_intro ?? "");
  const title = row.title ?? "";
  const [rTitle, rReflection, rIntro, ...rest] = renameAll(row.language, row.day, [title, reflection, intro, ...q, ...p]);
  return {
    ...row,
    title: row.title === null ? null : rTitle,
    reflection_markdown: row.reflection_markdown === null ? null : rReflection,
    prayer_intro: row.prayer_intro === null ? null : rIntro,
    discussion_questions: rest.slice(0, q.length),
    prayer_points: rest.slice(q.length),
    sermon_quotes_markdown: null,
    sermon_references: [],
    rag_context: null,
  };
}
