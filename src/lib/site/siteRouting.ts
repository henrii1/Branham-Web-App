import { NextResponse, type NextRequest } from "next/server";
import { FEATURES, IS_BIBLEVANGEL, SITE, SITES } from "./site";
import { SITE_LANG_COOKIE } from "./siteLanguage";

/** Other domains that should land on this site (308, path kept). */
const ALIAS_HOSTS: Record<string, string> = IS_BIBLEVANGEL ? { "bibleevangel.org": SITE.host, "www.bibleevangel.org": SITE.host } : {};

/** Paths a site doesn't have: answered with a plain 404 before any page renders. */
function isBlocked(pathname: string): boolean {
  if (!FEATURES.admin && (pathname.startsWith("/admin") || pathname.startsWith("/api/admin/") || pathname === "/api/altar/cron")) return true;
  if (!FEATURES.welcomeEmail && pathname === "/api/welcome-email") return true;
  return false;
}

/** Addresses BranhamSermons.ai hands to Biblevangel (nature /q pages redirect from the page, which knows their kind). */
const MOVED_TO_BIBLEVANGEL: RegExp[] = IS_BIBLEVANGEL
  ? []
  : [
      ...(FEATURES.natureSeries ? [] : [/^(\/(?:fr|es))?\/faq\/nature(\/.*)?$/]),
      ...(FEATURES.linksPage ? [] : [/^(\/(?:fr|es))?\/links\/?$/]),
    ];

/** /altar/r, /fr/altar/r/2026-12-01… — Biblevangel serves the general Family Altar at /altar. */
const GENERAL_ALTAR_RE = /^(\/(?:fr|es))?\/altar\/r(\/\d{4}-\d{2}-\d{2})?\/?$/;

/**
 * Site-level routing, before anything else in the middleware: domain aliases,
 * routes this site doesn't have, and addresses that moved. Returns null when
 * the request goes on as usual.
 */
export function buildSiteRouting(request: NextRequest): NextResponse | null {
  const host = (request.headers.get("host") ?? "").toLowerCase();
  const alias = ALIAS_HOSTS[host];
  if (alias) {
    const url = request.nextUrl.clone();
    url.protocol = "https:";
    url.host = alias;
    url.port = "";
    return NextResponse.redirect(url, 308);
  }

  const { pathname, searchParams } = request.nextUrl;
  if (isBlocked(pathname)) return new NextResponse("Not found", { status: 404 });

  if (FEATURES.generalAltarOnly) {
    const m = pathname.match(GENERAL_ALTAR_RE);
    if (m) {
      const url = request.nextUrl.clone();
      url.pathname = `${m[1] ?? ""}/altar${m[2] ?? ""}`;
      return NextResponse.redirect(url, 308);
    }
  }

  // Pages that moved to Biblevangel (the nature series, the links page in the
  // social bios): permanent redirects, so their search ranking follows them.
  if (MOVED_TO_BIBLEVANGEL.some((re) => re.test(pathname))) {
    return NextResponse.redirect(`${SITES.biblevangel.url}${pathname}${request.nextUrl.search}`, 301);
  }

  // BranhamSermons.ai's home is the chat, in one address for every language:
  // /fr and /es keep the reader's language for the chat and go to /.
  if (!FEATURES.homePage) {
    const m = pathname.match(/^\/(fr|es)\/?$/);
    if (m) {
      const url = request.nextUrl.clone();
      url.pathname = "/";
      const res = NextResponse.redirect(url, 308);
      res.cookies.set(SITE_LANG_COOKIE, m[1], { path: "/", maxAge: 31536000, sameSite: "lax" });
      return res;
    }
  }

  // No sermon search here: a sermon-search link opens Bible search.
  if (!FEATURES.sermonSearch && pathname === "/chat" && searchParams.get("mode") === "sermons") {
    const url = request.nextUrl.clone();
    url.searchParams.set("mode", "bible");
    return NextResponse.redirect(url, 307);
  }

  return null;
}
