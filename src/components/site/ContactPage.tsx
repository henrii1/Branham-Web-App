import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";
import { ContactForm } from "@/components/site/ContactForm";
import { FollowUs } from "@/components/site/FollowUs";
import { CONTACT_COPY } from "@/lib/site/contact";
import { SITE_NAME, SITE_URL, contactHref } from "@/lib/site/site";
import type { SiteLang } from "@/lib/site/siteLanguage";

export function buildContactMetadata(lang: SiteLang): Metadata {
  const c = CONTACT_COPY[lang];
  const url = (l: SiteLang) => `${SITE_URL}${contactHref(l)}`;
  return {
    title: { absolute: `${c.metaTitle} | ${SITE_NAME}` },
    description: c.metaDescription,
    robots: { index: true, follow: true },
    alternates: { canonical: url(lang), languages: { en: url("en"), fr: url("fr"), es: url("es"), "x-default": url("en") } },
    openGraph: { title: c.metaTitle, description: c.metaDescription, url: url(lang), type: "website", siteName: SITE_NAME, locale: lang },
  };
}

/** Biblevangel's contact page: a form in place of an email address. */
export function ContactPage({ lang }: { lang: SiteLang }) {
  const c = CONTACT_COPY[lang];
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader lang={lang} langHrefs={{ en: contactHref("en"), fr: contactHref("fr"), es: contactHref("es") }} tone="night" />
      <main lang={lang} className="flex-1">
        <div className="mx-auto flex max-w-[41.5rem] flex-col gap-8 px-5 pt-10 pb-16 lg:px-8 lg:pt-16">
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-[2rem] leading-[1.08] text-foreground lg:text-[2.6rem]">{c.title}</h1>
            <p className="text-[16.5px] leading-relaxed text-zinc-600 dark:text-zinc-300">{c.lede}</p>
          </div>
          <ContactForm copy={c} language={lang} />
          <p className="text-[13.5px] text-zinc-500 dark:text-zinc-400">{c.churchNote}</p>
          <FollowUs language={lang} />
        </div>
        <SiteFooter language={lang} />
      </main>
    </div>
  );
}
