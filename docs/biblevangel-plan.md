# Biblevangel.org: two sites from one codebase

Working plan. Items tagged **[YOU]** are yours: do them, then tell me and I continue. Everything else is mine. Every text change goes to you for approval before it ships. **No Model API changes** in this plan.

## The two sites

**BranhamSermons.ai** (stays as it is, minus the nature series)
- Home = sermon search (the chat), sign-in for chat history.
- FAQ = Bible questions + doctrinal questions.
- Family Altar (regular version), WhatsApp channel, Postmark welcome emails, admin tools (FAQ, nature series, altar, bulk email).
- Nature series pages redirect (301) to biblevangel.org.

**Biblevangel.org** (new)
- Home = today's home page structure, without the sermon search.
- Nature series, Bible questions, Bible search (chat, Bible mode only), links page, About, contact form, podcast (later).
- Family Altar = the existing general version (`/altar/r` today), served as `/altar`.
- References and Reader Notes always closed behind a drop-down.
- Calls to action = follow our socials (YouTube, TikTok, Instagram, Facebook) and podcasts. Never the WhatsApp channel.
- No welcome emails, no Postmark, no admin tools. Nature FAQs are still added from BranhamSermons.ai.
- Same logo, same Supabase, same Model API, same Cloudflare account.

## Setup

- [x] **[YOU]** Buy `biblevangel.org` on Cloudflare Registrar (your paid account). Optional: `bibleevangel.org` (other spelling, will redirect) and `biblevangel.com`.
- [x] **[YOU]** Create a Gmail for the site (e.g. biblevangel@gmail.com) to receive and answer contact messages.
- [x] **[YOU]** Cloudflare → biblevangel.org → Email Routing: turn on, add `contact@biblevangel.org` → the new Gmail, confirm the verification email. Email Sending onboarded (2026-12-21).
- [x] **[YOU]** Cloudflare → Turnstile: widget for `biblevangel.org` and `www.biblevangel.org` created. Site key (public): `0x4AAAAAAG60E2KJ8Ul25dsi`; keep the **secret key** safe (password manager) until I tell you to run `npx wrangler secret put TURNSTILE_SECRET_KEY --env biblevangel` (the new Worker must exist first).
- [x] **[YOU]** Supabase → Authentication → URL Configuration: add `https://biblevangel.org/**` (and `https://www.biblevangel.org/**`) to Redirect URLs.
- [ ] **[YOU]** Rename or create the social accounts (YouTube, TikTok, Instagram, Facebook, X) and send me the final URLs and handles.

## Code: one branch, two deploys (me)

- [x] `src/lib/site/site.ts`: one config per site (name, domain, features on/off); hardcoded URLs and brand strings now read from it.
- [x] Site chosen at **build** time by `NEXT_PUBLIC_SITE` (`src/lib/site/site.ts`, `FEATURES`): `wrangler.jsonc` has `env.biblevangel` (its own Worker, routes for biblevangel.org and bibleevangel.org, `send_email` binding, **no cron** — altar generation runs once, on the Branham Worker).
- [x] Scripts: `npm run deploy` (Branham, unchanged) and `npm run deploy:biblevangel`.
- [x] Middleware per site: block routes the site doesn't have (404), redirect `bibleevangel.org` and `www` to `biblevangel.org`, nature series 301 from Branham to Biblevangel.
- [x] Sign-ups record `user_metadata.signup_site` (no migration), so welcome emails and bulk email only go to BranhamSermons.ai sign-ups.

## Biblevangel pages (me, text for your approval)

- [x] Home: current home minus sermon search; WhatsApp sections → "Follow us" row.
- [x] Nature series (FAQ list, series page, `/q` pages): channel invitations → "Follow us".
- [x] Bible questions `/faq/bible` and Bible `/q` pages; References collapsed.
- [x] Chat: Bible search only (no Sermons switch, `mode=sermons` refused), References collapsed, sign-in rebranded.
- [x] `/altar` and day pages = general version; share images and links on biblevangel.org.
- [x] Links page, About (new text), footer, header, metadata, OG images, sitemap, `llms.txt`, manifest/icons.
- [x] `/contact`: form (name, email, message) + Turnstile → Cloudflare Email Sending to the verified Gmail. The address is never shown.
- [x] Hide or reword the one Bible answer that names Brother Branham in its body (`what-does-the-bible-teach-about-women-wearing-trousers`) on Biblevangel.

## BranhamSermons.ai changes (me, text for your approval)

- [x] Home = sermon search with sign-in.
- [x] FAQ = Bible + doctrinal; nature series removed (301s).
- [x] Links page and socials: decide what stays (WhatsApp channel at least).
- [ ] `/altar/r` and the staff "General" share switch: keep for now; retire once Biblevangel is live (links redirect to biblevangel.org/altar).

## Sign-in branding (text awaiting your approval)

- [ ] **[YOU]** Supabase → Authentication → Emails → Templates → **Magic Link**: paste the subject and body below (one template serves both sites, so it names neither). Save.
- [ ] **[YOU]** Google Cloud Console → APIs & Services → **OAuth consent screen** (Branding): App name → the approved name; Authorized domains → add `biblevangel.org` (keep `branhamsermons.ai`). Save. Nothing else changes: Google sends people back to Supabase, which already allows biblevangel.org.

Magic Link subject: `Your sign-in link and code`

Magic Link body (HTML):

```html
<h2>Sign in</h2>
<p>Tap the button to sign in:</p>
<p><a href="{{ .ConfirmationURL }}">Sign in</a></p>
<p>Or enter this code on the sign-in screen:</p>
<p style="font-size:24px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>The button works only in the browser where you asked to sign in. The code works on any device.</p>
<p>If you didn't ask to sign in, you can ignore this email.</p>
```

## Stage 1: local testing (you, on your computer, before anything goes live)

I start both sites and tell you when they're ready:
- BranhamSermons.ai: http://localhost:3000
- Biblevangel: http://localhost:8787 (the real production build, run on your computer)

- [ ] **[YOU]** Supabase → Authentication → URL Configuration → Redirect URLs: make sure `http://localhost:3000/**` and `http://localhost:8787/**` are listed (add any that are missing), so sign-in works locally.
- [ ] **[YOU]** Test BranhamSermons.ai (laptop and phone-sized window):
  - `/`: the chat, with Today's Family Altar above two "Try asking" questions; Bible/Sermons switch.
  - Ask one sermon question and one Bible question (each costs a little on the API; one of each is enough).
  - `/faq`: Bible and doctrinal questions, no nature series. `/faq/nature` and `/links` should send you to biblevangel.org (it will not load yet; the address bar is what counts).
  - `/fr`: lands on `/` and the site switches to French.
  - Family Altar, About, sign in, profile.
- [ ] **[YOU]** Test Biblevangel the same way:
  - Home, nature series, a nature question, Bible questions, one Bible question in the chat (References folded at the end).
  - No sermon search anywhere; the three hidden questions don't appear.
  - Family Altar (no Brother Branham name), About, Links, footer icons.
  - Contact form: send a test message. Locally no email goes out; I show you the message the site would have sent.
  - Sign up with a **new** email address: no welcome email should arrive.
- [ ] **[YOU]** Send me anything that looks wrong (a screenshot is enough). I fix it and we repeat until it's right.

## Stage 2: launch (together; I guide each step)

- [ ] Me: final build of both sites; commit and push.
- [ ] Me: `npm run deploy:biblevangel` (creates the `biblevangel` Worker and its routes).
- [ ] **[YOU]** Set the two private secrets (I give you the exact commands; you paste the values when asked): `TURNSTILE_SECRET_KEY` and `CONTACT_TO_EMAIL` (the Gmail).
- [ ] Me: copy the server keys from BranhamSermons.ai to the new Worker without displaying them (`CHAT_API_BEARER_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MODEL_API_BASE_URL`, and `YOUTUBE_API_KEY` if set).
- [ ] Together: check https://biblevangel.org live: pages, sign-in, contact form (this one really emails your Gmail), Ask the Bible, sharing, and that Google can read every page.
- [ ] Me: `npm run deploy` (BranhamSermons.ai changes go live the same day).
- [ ] Together: check https://branhamsermons.ai: chat home, redirects to biblevangel.org, Family Altar, sign-in.

## Stage 3: after launch (you, I guide)

- [ ] **[YOU]** Google Search Console: add `biblevangel.org` (Domain property, verified with a DNS record in Cloudflare), submit `https://biblevangel.org/sitemap.xml`.
- [ ] **[YOU]** Rename the social accounts and send me the new links and handles.
- [ ] Optional: reply to contact messages as contact@biblevangel.org from Gmail (needs Workers Paid, $5/month; steps in our chat of 2026-12-21).

## Later

- [ ] Podcast: **[YOU]** create two shows on Spotify for Creators (English, French) and submit them to Apple Podcasts; send me the RSS feeds. Me: podcast section (home + links) with an on-site player and Spotify/Apple links.
- [ ] Re-record the site tour for each site.
- [ ] Bible search citing other servants of God (needs API work; separate project).

## Decided

- Each site's copy of a Bible `/q` page is its own page for Google (self-canonical).
- Hidden on Biblevangel: trousers, makeup/jewellery, the message of the hour.
- Home page films: the channel's three newest uploads.
