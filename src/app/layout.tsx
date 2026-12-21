import { POSITIONING, SITE_TITLE } from "@/lib/site/positioning";
import { CONTACT_EMAIL, FEATURES, IS_BIBLEVANGEL, SITE_NAME, SITE_URL, contactHref } from "@/lib/site/site";
import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Fraunces, Geist, Geist_Mono, Newsreader } from "next/font/google";
import { AuthProvider } from "@/components/auth/AuthGate";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { createClient } from "@/lib/supabase/server";
import {
  THEME_COOKIE_NAME,
  normalizeThemePreference,
} from "@/lib/theme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
});

// Share-card question display face only — Fraunces' optical-size axis
// gives it real character at large display sizes (ball terminals, ink
// traps) that Newsreader's calmer literary tone doesn't, which is what a
// social pull-quote card wants. Not used anywhere else in the app.
const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  weight: ["600"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

// Keyword list order matters — most specific (already-ranking) phrases first
// so the existing rankings on "Branham Sermons Assistant" / "Branham Sermons AI"
// are reinforced before secondary terms get any signal. Google ignores the
// meta tag itself, but Bing / Yandex / DuckDuckGo / Kagi still use it.
const SITE_KEYWORDS = IS_BIBLEVANGEL
  ? [
      "Biblevangel",
      "Bible questions answered",
      "Christianity seen in nature",
      "does God exist",
      "ask the Bible",
      "family devotional",
      "daily devotion",
      "Bible study",
    ]
  : [
      "Branham Sermons Assistant",
      "Branham Sermons AI",
      "Branham Sermons search",
      "Branham Sermons",
      "Branham messages",
      "William Branham Messages",
      "William Branham Doctrines",
      "William Branham Beliefs",
      "Branham",
    ];

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: POSITIONING.en.medium,
  keywords: SITE_KEYWORDS,
  // Pages are indexable unless they say otherwise; private pages (auth,
  // profile, admin, conversations, shares, the general Family Altar) opt out.
  // This was noindex until 2026-11-30, which hid every page that didn't
  // override it: the home page, links, /faq/bible and /faq/nature.
  robots: {
    index: true,
    follow: true,
  },
};

// The old names stay as alternate names so existing rankings carry over (BranhamSermons.ai only).
const ALTERNATE_NAMES = IS_BIBLEVANGEL
  ? []
  : ["Branham Sermons Assistant", "Branham Sermons AI", "Branham Sermons search", "Branham Sermons", "Branham Messages"];

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: SITE_NAME,
  ...(ALTERNATE_NAMES.length ? { alternateName: ALTERNATE_NAMES } : {}),
  url: SITE_URL,
  // Schema.org `keywords` is recognised by structured-data parsers and
  // helps with entity-cluster recall for the secondary terms.
  keywords: SITE_KEYWORDS.join(", "),
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: SITE_NAME,
  ...(ALTERNATE_NAMES.length ? { alternateName: ALTERNATE_NAMES.slice(0, 3) } : {}),
  url: SITE_URL,
  logo: {
    "@type": "ImageObject",
    url: `${SITE_URL}/logo.png`,
    width: 1024,
    height: 1024,
  },
  image: `${SITE_URL}/logo.png`,
  // Topics this organisation is authoritative on. Helps Google's
  // knowledge-graph place us in the right entity cluster.
  knowsAbout: IS_BIBLEVANGEL
    ? ["Bible", "Christianity", "Existence of God", "Creation", "Christian devotional", "Salvation"]
    : [
        "William Marrion Branham",
        "Branham Sermons",
        "Branham Messages",
        "William Branham Doctrines",
        "William Branham Beliefs",
        "Serpent Seed doctrine",
        "Seven Church Ages",
        "Godhead",
        "Baptism in Jesus' Name",
      ],
  contactPoint: {
    "@type": "ContactPoint",
    ...(FEATURES.contactForm ? { url: `${SITE_URL}${contactHref("en")}` } : { email: CONTACT_EMAIL }),
    contactType: "customer support",
  },
};

const siteNavigationJsonLd = {
  "@context": "https://schema.org",
  "@type": "SiteNavigationElement",
  name: ["Chat", FEATURES.doctrinalFaq ? "Questions of Faith" : "Bible Questions"],
  url: [`${SITE_URL}/chat`, FEATURES.doctrinalFaq ? `${SITE_URL}/faq` : `${SITE_URL}/faq/bible`],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const cookieTheme = cookieStore.get(THEME_COOKIE_NAME)?.value;
  let initialTheme = normalizeThemePreference(cookieTheme);

  if (user) {
    const { data: profile, error } = await supabase
      .from("profiles")
      .select("theme_preference")
      .eq("user_id", user.id)
      .single();

    if (!error) {
      initialTheme = normalizeThemePreference(
        profile?.theme_preference,
        initialTheme,
      );
    }
  }

  return (
    <html
      lang="en"
      className={initialTheme === "dark" ? "dark" : undefined}
      data-theme={initialTheme}
    >
      <head>
        {/* llms.txt discovery hint (https://llmstxt.org). Set here as a raw
            <link> so it's emitted on every route — Next.js's Metadata.alternates
            is replaced per-page, so a layout-level alternates field gets
            wiped on any page that sets its own canonical. */}
        <link rel="alternate" type="text/plain" href="/llms.txt" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteNavigationJsonLd) }}
        />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} ${fraunces.variable} antialiased`}
      >
        <ThemeProvider initialTheme={initialTheme}>
          <AuthProvider initialUser={user}>{children}</AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
