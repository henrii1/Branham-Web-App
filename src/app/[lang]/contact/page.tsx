import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContactPage, buildContactMetadata } from "@/components/site/ContactPage";
import { FEATURES } from "@/lib/site/site";

const LANGS = ["fr", "es"] as const;
type Lang = (typeof LANGS)[number];
const isLang = (l: string): l is Lang => (LANGS as readonly string[]).includes(l);

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return isLang(lang) ? buildContactMetadata(lang) : {};
}

export default async function LocalizedContact({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!FEATURES.contactForm || !isLang(lang)) notFound();
  return <ContactPage lang={lang} />;
}
