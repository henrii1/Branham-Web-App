import type { ReactNode } from "react";
import { FOLLOW_COPY } from "@/lib/site/follow";
import { FOLLOW_KEYS, SOCIAL_LINKS, type SocialKey } from "@/lib/site/social";
import type { SiteLang } from "@/lib/site/siteLanguage";
import { FacebookIcon, InstagramIcon, TikTokIcon, WhatsAppIcon, XIcon, YouTubeIcon } from "./SocialIcons";

export const SOCIAL_NAMES: Record<SocialKey, string> = {
  whatsapp: "WhatsApp",
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  x: "X",
};

export function socialIcon(key: SocialKey, className?: string): ReactNode {
  const p = className ? { className } : {};
  switch (key) {
    case "whatsapp": return <WhatsAppIcon {...p} />;
    case "youtube": return <YouTubeIcon {...p} />;
    case "tiktok": return <TikTokIcon {...p} />;
    case "instagram": return <InstagramIcon {...p} />;
    case "facebook": return <FacebookIcon {...p} />;
    case "x": return <XIcon {...p} />;
  }
}

const asLang = (l: string): SiteLang => (l === "fr" || l === "es" ? l : "en");

/**
 * Biblevangel's call to action: follow us on YouTube, TikTok, Instagram, Facebook.
 * "dark" sits on the home page's green card, "card" on a page (end of the
 * nature series, Family Altar), "plain" is the buttons alone.
 */
export function FollowUs({
  language,
  tone = "card",
  className = "",
  title,
}: {
  language: string;
  tone?: "dark" | "card" | "plain";
  className?: string;
  /** Override the heading (e.g. the Family Altar's own). */
  title?: string;
}) {
  const c = FOLLOW_COPY[asLang(language)];
  const button =
    tone === "dark"
      ? "bg-white text-[#1f7a4c] hover:bg-[#edf0e8]"
      : "border border-zinc-300 bg-[var(--surface-base)] text-foreground hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800";
  const buttons = (
    <ul className="flex flex-wrap gap-2">
      {FOLLOW_KEYS.map((k) => (
        <li key={k}>
          <a
            href={SOCIAL_LINKS[k]}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-medium transition-colors ${button}`}
          >
            {socialIcon(k, "h-[18px] w-[18px]")}
            {SOCIAL_NAMES[k]}
          </a>
        </li>
      ))}
    </ul>
  );
  if (tone === "plain") return <div className={className}>{buttons}</div>;
  if (tone === "dark") {
    return (
      <div className={`rounded-[22px] bg-[#1f7a4c] p-7 text-white ${className}`}>
        <h3 className="font-display text-[1.6rem] leading-tight font-medium">{title ?? c.title}</h3>
        <p className="mt-2.5 mb-5 text-[15px] leading-normal text-white/85">{c.body}</p>
        {buttons}
      </div>
    );
  }
  return (
    <section className={`flex flex-col gap-2.5 rounded-2xl border border-[var(--series-line)] p-5 ${className}`}>
      <h2 className="font-display text-[1.3rem] leading-tight text-foreground">{title ?? c.title}</h2>
      <p className="mb-1.5 text-[15px] leading-relaxed text-zinc-600 dark:text-zinc-300">{c.body}</p>
      {buttons}
    </section>
  );
}
