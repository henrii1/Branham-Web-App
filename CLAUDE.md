# CLAUDE.md

Guidance for agents working in this repository. The full design lives in `.cursor/rules/design_spec.md`; the SSE contract this app consumes lives in `api_contract.md`. The backend it talks to is at `/Users/emeraldhenry/Branham-LLM-AI-API` — read that repo's `CLAUDE.md` whenever a change here touches the network contract.

## Project Overview

## Two sites from one codebase

The same code builds two sites, picked at **build time** by `NEXT_PUBLIC_SITE` (inlined into server and client code):

- **BranhamSermons.ai** (default, `npm run deploy`, Worker `branham-web-app`): the home page `/` is the chat (sermon search + Bible search); FAQ = Bible + doctrinal questions; Family Altar (full version, plus `/altar/r`); WhatsApp channel; welcome and bulk email; admin tools; the Family Altar cron.
- **Biblevangel** (`biblevangel.org`, `NEXT_PUBLIC_SITE=biblevangel`, `npm run deploy:biblevangel`, wrangler `env.biblevangel`, Worker `biblevangel`; `www` and the double-e spelling `bibleevangel.org` (+ `www`, bought 2026-12-26) redirect to it with a 308, path kept): the evangelism home page, the nature series, `/links`, Bible questions and Ask the Bible (Bible search only), the general Family Altar at `/altar`, a `/contact` form. No sermon search, doctrinal FAQ, WhatsApp channel, welcome email, admin or cron; calls to action are "Follow us" (YouTube, TikTok, Instagram, Facebook — `FollowUs`, `FOLLOW_COPY`).

Everything site-specific reads `src/lib/site/site.ts`: `SITE_ID`, `IS_BIBLEVANGEL`/`IS_BRANHAM`, `SITE_NAME`, `SITE_URL`, `siteTitle()`, `contactHref()` and **`FEATURES`** (one flag per feature). Never hard-code `https://branhamsermons.ai` or the brand name in new code. Routing per site is `src/lib/site/siteRouting.ts` (first step of the middleware): 404 for routes a site doesn't have, alias-host redirects, `/altar/r` → `/altar` on Biblevangel, and on BranhamSermons.ai 301s of the nature series and `/links` to biblevangel.org and `/fr`, `/es` → `/` (setting `site-lang`).

- **Shared database**: both sites use the same Supabase project. FAQ rows are filtered per site in JS (`SITE_KINDS`, `shownHere` in `seo-queries.ts`); `HIDDEN_ON_BIBLEVANGEL` (`lib/faq/siteFaqs.ts`) lists Bible slugs Biblevangel leaves out (trousers, makeup/jewellery, the message of the hour). Each site's copy of a Bible page is self-canonical (owner's choice, 2026-12-21). A nature `/q` page on BranhamSermons.ai 301s to biblevangel.org. Biblevangel lists and opens only conversations with `source_faq_kind` set.
- **Answers on Biblevangel** (`lib/markdown/adaptAnswerHtml.ts`): `adaptAnswerMarkdown` swaps info@branhamsermons.ai for the contact page and removes the WhatsApp-channel sentence (data layer: page, OG image and JSON-LD agree); `adaptAnswerHtml` folds the References section into a `<details>`.
- **Accounts**: onboarding writes `user_metadata.signup_site` once (kept if already set). `biblevangel` accounts get no welcome email (`/api/welcome-email`) and no bulk email (`recipients.ts`).
- **Contact form** (`/api/contact`, Biblevangel): Turnstile (`TURNSTILE_SITE_KEY` in `site.ts`, secret `TURNSTILE_SECRET_KEY`; Cloudflare's test keys on localhost), 5/hour per IP, sent with the `EMAIL` (`send_email`) binding from `contact@biblevangel.org` to the secret `CONTACT_TO_EMAIL` (must be a verified Email Routing destination on Workers Free), reply-to the visitor.
- **Podcast** (`lib/site/podcast.ts`, copy in `podcastCopy.ts`, `components/home/PodcastSection.tsx`): one show per language in `PODCASTS` (YouTube podcast playlist id, Spotify and Apple show URLs). The home page's `#podcast` section shows the playlist's three newest episodes (public playlist feed, sorted by date; the playlist is fed from the Spotify RSS feed, so episodes are the square cover letterboxed: `VideoCard square` crops to the square and puts the title underneath) and the listen buttons; the links page gets a row. Hidden until a show has something filled in; French and Spanish pages fall back to the English show with a note (French show planned for 2027).
- **Videos**: the home page shows the channel's three newest **Shorts** (titles mentioning Branham skipped; full-length uploads such as podcast episodes never appear there), so newer films made under the Biblevangel name replace the first ones.
- Text per site: positioning (`positioning.ts`), home overrides (`BIBLEVANGEL_HOME` in `home.ts`), About (`biblevangelContent.ts`), chat strings (`BIBLEVANGEL_STRINGS`), FAQ description (`faqPageCopy.ts`), `llms.txt`, sitemap.

**Positioning and name.** BranhamSermons.ai is described sermons first: search William Branham's sermons, study the Bible, grow every day (Family Altar). "Branham Sermons Assistant" / "Branham Sermons AI" stay only as `alternateName`s and keywords so existing search rankings carry over. Biblevangel is described: see God in creation (Christianity Seen in Nature), study the Bible, grow every day. The short and medium lines live in `src/lib/site/positioning.ts`; the long form is the About lead. Every WhatsApp channel invitation (BranhamSermons.ai only) is about **daily Christian growth**. Languages are listed English, French, Spanish wherever readers pick one (`LangSwitcher`, the chat language pill, `LANGUAGES`, About).

Branham Web App — Next.js 16 (App Router) + React 19 + Supabase frontend for `branhamsermons.ai`. It is the user-facing chat client; the **only** AI endpoint it calls is the Branham LLM API (a private Cloud Run service). All chat traffic is proxied through a same-origin server route so the API bearer token never enters the browser bundle.

Deployed to **Cloudflare Workers** via the `@opennextjs/cloudflare` adapter (not Vercel, not the deprecated `@cloudflare/next-on-pages`).

## Commands

```bash
# Dev server (Turbopack)
npm run dev

# Production build (webpack — needed for OpenNext)
npm run build

# Local Cloudflare Worker preview (build with OpenNext, serve on workerd)
npm run preview
# Same, on http://localhost:8787 with localhost as origin (no https redirect; use this to test in a browser)
npm run preview:local

# Biblevangel (same code, NEXT_PUBLIC_SITE=biblevangel)
npm run dev:biblevangel
npm run preview:biblevangel   # http://localhost:8787
npm run deploy:biblevangel    # Worker "biblevangel" (wrangler env.biblevangel)

# Deploy to Cloudflare
npm run deploy        # build + deploy
npm run upload        # build + upload (no traffic shift)

# Lint
npm run lint

# Regenerate Cloudflare env types after wrangler.jsonc changes
npm run cf-typegen
```

## Architecture

### Stack

- **Next.js 16.1.6** — App Router, React Server Components by default, Client Components for interactive surfaces.
- **React 19.2.3**.
- **Tailwind CSS v4** + `@tailwindcss/typography`.
- **Supabase** (`@supabase/supabase-js`, `@supabase/ssr`) — Postgres, Auth (Google OAuth + Email OTP), RLS for per-user data.
- **`marked` v17** — markdown rendering with a custom security-restricted renderer.
- **`html-to-image`** — client-side rasterization of the share card (JPEG for sharing, PNG for download). Dynamically imported only inside `src/lib/share/generateShareCard.ts`, which runs once the Share modal is open — never a static top-level import, per the latency-first constraint (see below).
- **Cloudflare Workers** runtime via **`@opennextjs/cloudflare` v1.17.x**. Wrangler v4. `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`.
- **Postmark** (Server token via secret) — transactional welcome emails.

### Source layout

```
src/
├── app/
│   ├── layout.tsx                          # Root
│   ├── page.tsx                            # Landing
│   ├── (auth)/{login,signup,onboarding/language,profile}/page.tsx
│   ├── (app)/
│   │   ├── chat/page.tsx                   # New chat
│   │   ├── chat/[conversationId]/page.tsx  # Existing conversation
│   │   ├── q/[slug]/page.tsx               # SEO answer pages
│   │   └── faq/page.tsx
│   ├── share/[hash]/page.tsx               # ★ Public read-only conversation share (EN)
│   ├── [lang]/share/[hash]/page.tsx        # ★ Public read-only conversation share (ES/FR)
│   ├── about/page.tsx, [lang]/about/page.tsx  # Static About page (EN / ES+FR); copy lives in lib/about/content.ts, rendered by components/about/AboutPage.tsx
│   ├── sitemap.ts
│   └── api/
│       ├── chat/route.ts                   # ★ SSE proxy to Model API (server-only)
│       ├── welcome-email/route.ts
│       └── auth/callback/route.ts
├── components/
│   ├── chat/
│   │   ├── ChatShell.tsx                   # ★ Orchestration + SSE state machine + persistence
│   │   ├── MessageList.tsx                 # Streaming message list + "Finalizing…" indicator
│   │   ├── MessageBubble.tsx               # Final message render with citation pills; reused as-is on the public share page
│   │   ├── ChatPanel.tsx, SourcesPanel.tsx, Composer.tsx
│   │   ├── ConversationSidebar.tsx, MobileHeader.tsx, SidebarRail.tsx
│   │   ├── LoginModal.tsx, AnonymousBanner.tsx
│   │   ├── SearchModeToggle.tsx, SearchModeModal.tsx      # ★ Sermon search / Bible search switch + the question new sign-ups are asked
│   │   ├── SensitiveUseBanner.tsx          # Persistent "not for personal questions" header banner
│   │   ├── ShareModal.tsx                  # ★ Share link/copy + card background+text-shade picker + download
│   │   ├── ShareCardTemplate.tsx           # ★ Off-screen 1200×630 DOM node captured by html-to-image
│   │   └── DragDivider.tsx, WelcomeEmailTrigger.tsx
│   └── share/
│       └── SharePageShell.tsx              # ★ Read-only conversation view + continue/fork button
├── lib/
│   ├── sse/parser.ts                       # ★ SSE event parsing (snake → camel mapping)
│   ├── chat/
│   │   ├── types.ts                        # Message, RagData, StreamingStatus
│   │   └── forkFromShare.ts                # ★ Forks a shared conversation into a new owned one
│   ├── share/
│   │   ├── cardBackgrounds.ts              # ★ Share-card background photo + text-shade config
│   │   └── generateShareCard.ts            # ★ html-to-image wrapper (dynamic import only)
│   ├── markdown/
│   │   ├── render.ts                       # marked + sanitization (no raw HTML)
│   │   ├── citations.ts                    # Citation pills + Evidence label + truncateAfterFirstCitation (share-card excerpt)
│   │   ├── chatPostprocess.ts              # --- dividers, Reader Note normalization
│   │   ├── ragPostprocess.ts               # Strip boilerplate from RAG context
│   │   └── ngramHighlight.ts               # ★ Literal query/passage word-overlap highlighting (Sources panel only)
│   ├── db/
│   │   ├── queries.ts                      # ★ Typed Supabase reads/writes (browser client, RLS-scoped to the caller)
│   │   └── share-queries.ts                # ★ Public share reads — goes through RPCs, never a direct table select on conversation_shares/chat_messages (see "Conversation sharing" below)
│   ├── supabase/{client,server,middleware}.ts
│   ├── security/{rateLimit,requestHeaders}.ts
│   ├── email/sendWelcomeEmail.ts
│   └── utils/{ids,time,answerDedup}.ts
└── styles/globals.css
```

### Auth model

- Supabase Auth (Google OAuth + Email OTP). Sessions are cookie-based via `@supabase/ssr`.
- Browser client: `lib/supabase/client.ts` (anon key from `NEXT_PUBLIC_*`).
- Server client: `lib/supabase/server.ts` (reads session cookies).
- Session refresh middleware: `src/middleware.ts`.
- **Email sign-in** (`AuthForm`): one email carries a link and a 8-digit code (the Magic Link template in the Supabase dashboard must include `{{ .Token }}`). The link is PKCE, so it only works in the browser that asked for it; the code (`verifyOtp`, type `email`) works anywhere and is offered on the "Check your email" screen and through "I already have a code". After a code it goes where the callback would (onboarding or `next`).
- **Anonymous chat is allowed** for the first few turns; persistence is gated on `userId !== null`. Anonymous users hit a per-IP rate-limit at the proxy (10 req/min).

### Supabase schema (chat-relevant tables)

| Table | Purpose | Key columns |
|---|---|---|
| `profiles` | Per-user metadata | `user_id` (PK→auth.users), `display_name`, `language`, `welcome_email_sent_at` |
| `conversations` | One row per chat thread | `id` (uuid PK), `user_id`, `title`, `conversation_summary`, `created_at`, `updated_at` |
| `chat_messages` | Per-message rows (markdown content) | `id` PK, `conversation_id`, `user_id`, `role` (`user`\|`assistant`), `content`, `created_at` |
| `conversation_rag` | Latest RAG context for a thread (1:1) | `conversation_id` PK, `rag_context`, `retrieval_query`, `retrieval_metadata` (jsonb), `updated_at` |
| `conversation_shares` | Public read-only share links for a conversation | `id` PK, `share_hash` (unique, unguessable), `conversation_id`, `owner_id`, `language`, `cutoff_created_at`, `title_snapshot`, `rag_context_snapshot`, `retrieval_query_snapshot`, `retrieval_metadata_snapshot`, `conversation_summary_snapshot`, `created_at` |
| `archived_accounts` | Email record for archived (soft-deleted) accounts — service-role only | `user_id` PK, `email`, `archived_at` |
| `seo_cache` | Public Q/A pages | `slug` PK, `question`, `answer_markdown`, `rag_context`, etc. |
| `sermon_metadata` | Pre-seeded sermon titles by `date_id` | `date_id` PK, `title`, `language` |
| `intro_messages` | Email templates | `id`, `language`, `subject`, `body_markdown` |

RLS is enforced everywhere: users see only their own conversations/messages. Migrations live under `supabase/migrations/`.

## Chat flow end-to-end

This is the load-bearing flow. Touch with care.

### 1. User submits a message

`Composer` → `ChatShell.handleSendMessage(content)`:
- If anonymous and there's already a user message in this thread, open `LoginModal` and stop.
- Build the request body:
  ```ts
  {
    conversation_id: conversationId,
    query: content,
    user_language: "en",
    conversation_summary?: prior summary (follow-ups only),
    history_window?: messages.map(m => ({ role, content })),
  }
  ```
- Append the user message to local state immediately.
- Set `streamingStatus = "connecting"`, clear `streamBuffer` / `ragData` / `error`.
- Logged-in users: fire-and-forget `saveMessage()` for the user message (creating the `conversations` row first if needed). The promise is parked on `dbReadyRef` so the assistant write later waits for it.

### 2. POST to the same-origin proxy

```ts
fetch("/api/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(requestBody),
  signal: controller.signal,
})
```

`src/app/api/chat/route.ts` runs on Cloudflare Workers and:
1. Parses & size-validates the body (conversation_id ≤128, query ≤4000, history ≤12 messages of ≤4000 each).
2. For anonymous users, applies a 10-req/min per-IP fixed-window rate-limit (`lib/security/rateLimit.ts`).
3. Proxies to `${MODEL_API_BASE_URL}/api/chat` with `Authorization: Bearer ${CHAT_API_BEARER_KEY}` injected from a Workers secret.
4. Streams the upstream body back as SSE with headers `Content-Type: text/event-stream`, `Cache-Control: no-store, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no` (an explicit pull-based ReadableStream guarantees per-chunk forwarding).

### 3. Browser parses the SSE stream

`src/lib/sse/parser.ts: processSSEStream(reader, onEvent, signal)` walks the byte stream line-by-line, normalizes `\r\n`, accumulates multi-line `data:` fields, flushes on blank lines.

`parseChatEvent` maps the wire format (snake_case) to the typed `ChatSSEEvent` (camelCase):

| Wire event | Parsed shape |
|---|---|
| `start` | `{ type: "start", conversationId }` |
| `rag` | `{ type: "rag", retrievalQuery, ragContext, retrieval }` |
| `delta` | `{ type: "delta", text }` |
| `final` | `{ type: "final", mode, answer, externalInfo, conversationSummary, querySummary }` |
| `done` | `{ type: "done", ok }` |
| `error` | `{ type: "error", mode, answer }` |

Unknown event types return `null` and are silently skipped — **adding new events on the API side is a non-breaking change**.

### 4. State machine (`ChatShell`)

`StreamingStatus` ∈ `idle | connecting | rag_received | streaming | complete | error`.

| Event | Status | Side effect |
|---|---|---|
| (POST sent) | `connecting` | Spinner shown |
| `start` | (no change) | Capture `conversation_id` |
| `rag` | `rag_received` | Populate `ragData` for `SourcesPanel`. **`MessageList`'s "Finalizing response…" indicator renders only while `status === "rag_received"`** (`MessageList.tsx` ~L36–43). On desktop, switch to Sources tab; on mobile, set `sourcesReady=true` (no forced switch). |
| `delta` (first) | `streaming` | Append text to `streamBuffer`; `StreamingText` renders markdown live with a blinking caret. On mobile, set `chatReady=true`. |
| `delta` (subsequent) | (no change) | Append to buffer; re-render |
| `final` | `complete` | **Replace streamed buffer with `final.answer`** (the deltas were display-only). Append assistant message to `messages`. Trigger persistence (see below). |
| `done` | `idle` | Cleanup |
| `error` | `error` | Banner; clear buffer; do NOT overwrite `conversation_summary` |

### 5. Persistence (logged-in users only, fired on `final`)

`ChatShell` awaits the user-message DB promise (`dbReadyRef`) then runs `Promise.all([...])`:

- **`saveMessage(id, conversation_id, user_id, "assistant", final.answer)`** → `chat_messages`. Content is the canonical markdown answer (no "Answer:" prefix — `stripAnswerPrefix` is applied at render time, not at write time).
- **`upsertRag(conversation_id, postprocessRag(final.ragContext is from rag event, not final), retrieval_query, retrieval_metadata)`** → `conversation_rag` (UPSERT on `conversation_id`). The `ragContext` is preprocessed via `postprocessRag()` to remove boilerplate before storage.
- **`updateConversationAfterTurn(conversation_id, final.conversationSummary)`** → `conversations.conversation_summary`. **This is the source of truth for memory handoff to the next turn** — the next request reads it back and sends it as `conversation_summary`. If `conversationSummary` is null, `updated_at` is bumped to keep the conversation at the top of the sidebar.
- **`renameConversation(conversation_id, final.querySummary)`** — only when this is a brand-new conversation AND `querySummary` is truthy (auto-title for first turn). All other turns return `querySummary: null` and this is skipped.

### 6. Markdown rendering pipeline

Rendering is split into a "live streaming" path and a "final/historical" path because citation-pill DOM rewriting is too expensive to run on every token.

**Streaming** (`MessageList.tsx → StreamingText`): on every delta, recompute `renderMarkdown(postprocessChatResponse(stripParagraphLetterSuffixes(streamBuffer)))`. **No `applyCitations()`** at this stage. Append a blinking caret span.

**Final / historical** (`MessageBubble.tsx`): same pipeline plus `stripAnswerPrefix` and `applyCitations(html)`. Citation pills are matched by regex (e.g. `[TITLE — 65-1128M: ¶12–¶14]`) and wrapped in `<span class="citation-pill">…</span>`; "Evidence:" is wrapped in `<span class="evidence-label">Evidence</span>` and adjacent pills get a separator span for mobile reflow.

**Security guarantees in `lib/markdown/render.ts`**:
- Custom marked renderer drops all raw HTML (`html() => ""`).
- Links are restricted to `http(s)://` schemes; everything else renders as plain text.
- All anchors get `target="_blank" rel="noopener noreferrer"`.
- This means: **the API must not rely on emitting raw `<div>`, `<table>`, `<script>`, or unsafe URLs** — they will be silently stripped.

`chatPostprocess.ts` adds visual structure (dividers above `Quotes` / `References` / `Unverified Information`, normalizes Reader-Note headings, downsizes them). `ragPostprocess.ts` strips repeated sermon-title/copyright/contact boilerplate from the retrieved chunks before they're shown in `SourcesPanel`.

## Wire-format invariants — what breaks if the API changes them

The `parser.ts` switch and `ChatShell` state machine hard-code event names and field names. Treat these as the public contract between the two repos.

1. **Event names**: `start`, `rag`, `delta`, `final`, `done`, `error`. Renaming any of them silently drops the event.
2. **Field names** (snake_case on the wire):
   - `start.conversation_id`
   - `rag.retrieval_query`, `rag.rag_context`, `rag.retrieval`
   - `delta.text`
   - `final.mode`, `final.answer`, `final.external_info`, `final.conversation_summary`, `final.query_summary`
   - `done.ok`; `error.mode`, `error.answer`
3. **Ordering**: `start → rag? → delta* → final → done` (or `error → done`). `rag` must precede the first `delta` for the placeholder UX to work.
4. **Per-chunk delta cadence**: deltas must arrive as the model produces them. If the API buffers all deltas and flushes them at the end, the user sees "Finalizing response…" too long and then the answer renders all-at-once. (See the API repo's MODE B note.)
5. **`final.answer` is canonical** and overwrites the streamed buffer; it must be present and non-empty on success.
6. **Markdown only** — no raw HTML, no non-`http(s)` URLs (they're stripped client-side).
7. **`final.conversation_summary`** must be returned for memory continuity; if it's chronically null, follow-up retrieval quality degrades.

### Safe (additive) API changes

- Adding new event types — parser ignores unknown events.
- Adding new fields on existing events — parser uses optional chaining.
- Adding new values for `final.mode` — unknown modes fall through to "answer" treatment.

### Coordinated changes

If you change a wire-format invariant on the API side, you must also patch (in one logical change set):
- `src/lib/sse/parser.ts` (event/field mapping + types)
- `src/components/chat/ChatShell.tsx` (state machine, persistence)
- `src/lib/db/queries.ts` (if persisted shapes change)
- `src/lib/chat/types.ts` (if union types change)
- `api_contract.md` (the source of truth)
- `CLAUDE.md` here and on the API side

## Home page (Biblevangel)

On BranhamSermons.ai `/` is the chat (`ChatPage`, Today's Family Altar above two "Try asking" questions). On Biblevangel, `/` (+ `/fr`, `/es`; `components/home/HomePage.tsx`, text in `src/lib/site/home.ts`, data from `lib/site/homeData.ts`) is the evangelism front door; the chat lives at `/chat`. It reads from night to day: the night-sky hero (`public/home/night-sky*.jpg`, Giles Laurent, CC BY-SA 4.0 — credited under the footer) and the nature series as a five-part path for anyone; "Stories from creation" (YouTube Shorts) as the sky turns; the podcast at sunrise (`PodcastSection` carries the opening day gradient, for seekers and believers alike); daylight for believers (Bible Questions Answered first — growth groups only, `HOME_FEATURED_GROUPS`/`HOME_TOPIC_GROUPS` — then Family Altar and the WhatsApp channel; Bible search only as a small link); the sermon search last and quiet. **Doctrinal questions never appear on the home page.** Brand colours are `--home-*` in `globals.css` (dark-mode values included).

- **Language**: the middleware sends a GET of `/` to `/fr` or `/es` (307, `no-store`) when the cookie `site-lang` says so, else when the browser's *first* Accept-Language is French or Spanish; anything else stays English. Crawlers and link-preview fetchers are never redirected. `LangSwitcher` (and the chat's language pill for visitors) sets `site-lang` (`lib/site/siteLanguage.ts`).
- **Videos** (`lib/site/youtube.ts`): the channel's **three newest Shorts**, newest first (titles mentioning Branham skipped; full-length uploads are left out: the feed marks Shorts with `/shorts/` links, and with `YOUTUBE_API_KEY` the feed's flags override the API's ≤3-min guess, since a podcast episode can be that short); everything else is behind "More on YouTube". `FEATURED_VIDEOS` (Nature Series Parts 1–3, with stored titles) is only the fallback when YouTube can't be reached. The intro (`videosIntro`) is kept general so it fits whatever films are shown. Hashtags are stripped from titles (`cleanTitle`). Shorts (feed link `/shorts/`, or ≤3 min via the API) show upright side by side, a swipeable row on phones. Live titles come from the public RSS feed (only the 15 newest uploads) unless the optional secret `YOUTUBE_API_KEY` is set, then from the Data API over every upload. With no public videos the section shows the "Subscribe on YouTube" invitation (the site's own films were removed 2026-11-17; the reels go to YouTube). `VideoCard` plays in place via youtube-nocookie only after a tap. Footage sources for new Shorts: `docs/video-sources.md`.
- **SiteHeader** (`components/site/SiteHeader.tsx`) is the one header for home, FAQ, `/faq/bible`, `/faq/nature`, Family Altar and About: nav (xl+), language switcher, an **Ask** menu (Ask the Bible / Search the sermons — the only way the site asks which search), and on smaller screens a full-screen menu mirroring the links page. **Account**: after the page shows, the session cookie is read client-side; visitors get "Sign in" (sm+), signed-in readers an initial button with Your chats / Profile and settings / Sign out (also at the bottom of the phone menu). Nothing renders while checking, so the server HTML never guesses.

## Site tour

A one-minute walkthrough (`public/tour/tour-<lang>-<desk|phone>.mp4`, cover `.jpg`, small `-thumb.jpg`; en/fr/es) opened by `SiteTour` (`components/site/SiteTour.tsx`, copy in `lib/site/tour.ts`, thumbnail `TourThumb`) from the home hero, About's "Where to start" and the links page. It plays over the page, muted with on-screen captions, and picks the landscape recording for a wide screen with a mouse, the portrait one otherwise (tablets included). Not on YouTube on purpose: the channel is for the nature films. Made with the git-ignored `reels_dir/site_tour` (`record.js` drives the site in Playwright and replays real answers from `fixtures/`, `compose.py` frames and captions it); re-record after a visible UI change.

## Search indexing

The root layout's default is `robots: index, follow`; private pages opt out explicitly (`(auth)/layout.tsx` for sign-in/sign-up/onboarding/profile, admin, `/chat/[id]`, shares, the general Family Altar `/altar/r`). Public pages also set `index, follow` themselves. Until 2026-11-30 the default was noindex, and every page that forgot to override it (the home page, links, `/faq/bible`, `/faq/nature`) was dropped by Google. A new public page needs no robots setting; a new private page must set `index: false`. Check with `curl -s -A Googlebot <url> | grep 'name="robots"'`.

## Scrolling

Reading pages (home, FAQ, `/faq/bible`, `/faq/nature`, Family Altar, About, links, sign-in) scroll the **window**: `min-h-dvh` roots, no inner scroll box, `SiteHeader` is `sticky` (the Family Altar week list is sticky on desktop). Keyboard scrolling, the phone address bar, anchors and back-button position depend on this — don't wrap a reading page in `h-dvh overflow-y-auto` again. Only the app screens lock the window: their root has the class **`app-screen`** (ChatShell, SeoShell, SharePageShell), and `globals.css` applies `overflow: hidden` to `html`/`body` only via `html:has(.app-screen)`. FAQ answers render in full at once (`TypewriterRenderer` defaults to `skipAnimation`): they are promised as instant, the page can be scrolled immediately, and the answer is in the server HTML.

## One green theme

The whole app is green: light = pale green on white; dark = **charcoal with a whisper of green** (oklch hue 160, chroma ≈0.01; Material/Apple dark guidance), surfaces getting clearly lighter as they rise (sidebar → page → panels → cards → hovers) and green kept for accents (leaf `#8fc29e` buttons, links, pills, chips). The home page's night sections stay forest green on purpose. It's carried by `globals.css`, not by components: the surface tokens (`--background`, `--surface-*`, `--ring-color`) are green, and **Tailwind's `zinc-*` palette is overridden with green-tinted neutrals and `blue-*` with brand green** (both themes), so every older screen written with zinc/blue classes follows. Primary buttons use `--home-meadow` (dark mode `--home-leaf` with `--home-night` text). Amber stays as the Family Altar's accent and the passage-highlight colour. **Light is the default**; dark only by choice: the cookie `branham-theme-choice` is written only when someone picks a theme (ThemeProvider `setTheme`), and a signed-in reader's `profiles.theme_preference` wins. (The old `branham-theme` cookie was written on every visit while dark was the default, so it's ignored.) New UI: use the zinc classes or the `--home-*` tokens; don't hard-code greys or blues.

## Bible questions page

`/faq/bible` (+ `/fr`, `/es`; `BibleQuestionsPage`, `BibleQuestionsList`, copy/metadata in `lib/faq/bibleQuestions.ts`): every Bible FAQ by topic (group), a search that filters as you type, topic chips (`#topic-<groupId>`, used by the home page), three per topic until "N more". Ends with Ask the Bible. A ready answer is instant; a new Bible answer takes 30–45 s (measured 2026-11-14: rag ~2.5 s, final 30–46 s, text arrives only at the end).

## Sermon search / Bible search

The chat has two modes. **Bible search** sends `search_mode: "bible"`; the `/api/chat` proxy (not the browser) turns that into the Model API's Bible FAQ mode (`response_mode: "faq"`, `faq_kind: "bible"`) when there is no `history_window` (first question), and `followup_kind: "bible"` after that. A `response_mode` sent by the browser is dropped. Sermon search is the normal chat.

- **No question modal any more.** The mode comes from the link that opened the chat (`/chat?mode=bible|sermons` — every "Ask" entry on the site uses one), else the reader's **last-used mode**: account metadata `search_mode` (`accountSearchMode`; accounts created before 2026-11-01 without one default to sermons, newer ones to Bible), else this browser's `localStorage` `search-mode-choice`, else **Bible search**. The mode of a new chat's first question is saved to both. `/profile` → Default search still edits the metadata.
- **The Bible/Sermons switch shows only on a new chat**; a chat keeps its mode for every follow-up (stored as `conversations.source_faq_kind = 'bible'`).
- **Bible search has no passages panel** (desktop or phone, no Passages tab, no swipe, no answer-view switch); the answer takes the full width. Same for Bible and nature `/q` pages (`SeoShell` `answerOnly`). **Sermon search** (and doctrinal `/q` pages) show passages in a right-hand column on desktop and the Passages tab on phones.
- **New-chat screens** (`ChatWelcome.tsx`): Bible = "Ask the Bible", the answered questions first (search + four featured, `useBibleQuestions` loads them client-side per language), then "or ask your own question" and a note that a new answer takes 30–45 s. Sermons = what it is, a sample citation, three "Try asking" questions (sent on tap) and a strip to the Bible questions.
- **Bible loading stages** (`MessageList` `StagedIndicator`): Searching the Scriptures → Structuring the answer (8 s) → Finalizing the response (22 s), timed from the measurements above, with an optional "While you wait" link to the closest answered question (`closestAnswered`). Sermon search keeps "Finalizing response…".
- **Chat language for visitors who aren't signed in** follows the site language (`readSiteLanguage`) and is sent as `user_language`; signed-in readers keep their profile language.
- **Sign-up from the chat** (`LoginModal` `next`) returns to `/chat?mode=<current mode>` after sign-up and the profile step. Visitors still get one question, no follow-ups and no history.
- **Nudge**: the option the reader hasn't asked a question with yet glows (`.search-mode-nudge`) until tried (`search-mode-tried`).

## Conversation sharing

Lets a user turn a saved conversation into a public, read-only `/share/[hash]` (+ `/[lang]/share/[hash]`) link, and generate a downloadable PNG card (question + answer excerpt + citation) for posting elsewhere. SEO `/q/[slug]` pages get a lighter-weight variant that shares the page's own canonical URL directly, with no database row at all (the page is already public and permanent).

### Data model and the security model behind it

`conversation_shares` pins `title_snapshot`, `conversation_summary_snapshot`, `rag_context_snapshot`, `retrieval_query_snapshot`, `retrieval_metadata_snapshot`, and `cutoff_created_at` at share-creation time. **The public share path never reads the live `conversations` row** — title/summary/RAG context for a share always come from these pinned snapshot columns, never a live join. This is deliberate: `conversations.conversation_summary` is rewritten on every turn, so a live read would leak content from turns created *after* the share's cutoff even though `chat_messages` itself stays properly cutoff-gated.

Both `conversation_shares` and the public-share path onto `chat_messages` are read **only through `security definer` RPC functions that take the share hash as an argument** — never a direct `.from(table).select()`:

- `get_conversation_share(p_share_hash text) returns conversation_shares` — the only way to read a share row. Direct table `select` is revoked from `anon`/`authenticated` (`revoke select on conversation_shares from anon, authenticated`), so a bare `select *` from the anon key returns "permission denied" — there is no query shape that enumerates every share in the table, only exact-hash lookup.
- `get_shared_messages(p_share_hash text) returns setof chat_messages` — the only way to read a shared conversation's messages. **This one matters more than it looks**: `chat_messages` retains the project-wide default `SELECT` grant for `anon`/`authenticated` (unlike `conversation_shares`, which had it explicitly revoked), so a naive RLS policy of the shape `using (exists (select 1 from conversation_shares where conversation_id = chat_messages.conversation_id and ...))` — gating only on "does some share exist for this conversation" — would let anyone holding the public anon key bulk-read every shared conversation's message content with no hash at all. This was found and fixed post-implementation (migration `008_fix_chat_messages_share_leak.sql`); if you ever touch `chat_messages` RLS, preserve the property that shared-message access requires presenting the exact `share_hash`, not just "this conversation happens to be shared by someone."

Both RPCs are `security definer` with `set search_path = public` (required — an unpinned `search_path` on a security-definer function is its own vulnerability class) and `grant execute ... to anon, authenticated`.

`src/lib/db/share-queries.ts` wraps both RPCs for client/server code; never bypass it with a direct `.from("conversation_shares")` or `.from("chat_messages")` call on the public read path.

### Continue / fork flow (`src/lib/chat/forkFromShare.ts`)

- **Owner** clicking their own share's continue action routes straight to `/chat/[conversation_id]` — no fork, no new row.
- **Anonymous visitor**: `pending_share_hash` is stashed in `localStorage`, `LoginModal` opens; after auth completes and the user lands back on `/chat`, `ChatShell`'s init effect picks up that key (mutually exclusive with the analogous `pending_seo_slug` SEO-follow-up handoff) and forks.
- **Logged-in, non-owner**: `forkConversationFromShare(shareHash, newOwnerId)` copies the visible messages into a **new** `conversations`/`chat_messages` row set owned by the visitor (via the normal RLS-scoped `queries.ts` writes — `newOwnerId` must always be the caller's own id, never `share.owner_id`), seeds `conversation_rag`/`conversation_summary` from the share's pinned snapshots, and redirects to the new conversation. Messages are copied via a **sequential** loop (not `Promise.all`) so each row's server-assigned `created_at` stays monotonic.

### Card generation

`ShareModal` renders a live-scaled preview of `ShareCardTemplate` and rasterizes the full-size node via `html-to-image` on click (`src/lib/share/generateShareCard.ts` — dynamic-import only, see Stack above; `renderCardToPng` takes the target width/height as a parameter — it must match `CARD_DIMENSIONS[format]`, or the capture silently clips to the wrong crop). Three formats, in this order in the modal: `portrait` (1080×1920, labelled WhatsApp — Status/Stories; the default), `post` (1080×1350, 4:5, labelled Instagram: the tallest shape Instagram's feed shows uncropped; 9:16 gets cut top and bottom) and `tiktok` (1080×1920, laid out by `LAYOUT` in `ShareCardTemplate.tsx` clear of TikTok's own overlay — its caption covers roughly the bottom 380px and its button column the right ~170px). The old 1200×630 Facebook format was removed (Facebook still gets the OG preview through Share link). all share the same five background photos via `background-size: cover`, no separate portrait assets needed. Background is one of five photos (light, dark, forest, leaves, sunrise under `public/share-backgrounds/`) + a light/dark text-shade toggle that works on every background; each background picks a sensible default shade (`src/lib/share/cardBackgrounds.ts`).

Every card carries a bottom-left corner brand mark (`logo.png` icon + "Branham Sermons Assistant", matching the header's `BrandLogo.tsx` lockup) — plain text, no arrow, no URL, no link color; it's a logo, not a second call-to-action. Uses a plain `<img src="/logo.png">` against the public static path rather than `next/image`'s optimization proxy, so the icon is guaranteed loaded before `html-to-image` captures the DOM (same precedent as `src/app/opengraph-image.tsx`). Rasterized identically wherever the card is generated — Share image / Download image and the live preview all use this one template (see "Sharing the card" below).

The card also carries a bottom-right QR code encoding the exact deep link (`readMoreUrl`), with the "Read more →" text shortened to just the bare domain (`new URL(readMoreUrl).host`, not the full URL — too long to read or type by hand). This is what makes the downloadable card self-contained on platforms where it travels with no accompanying clickable link (WhatsApp Status, Instagram, saved and reposted elsewhere). Generated via `qrcode-generator` (`src/lib/share/generateQrMatrix.ts`, dynamic-import-only — same latency-first rule as `html-to-image`, since `ShareModal`/`ShareCardTemplate` are statically imported into `ChatShell`), producing a boolean module matrix rendered as a grid of divs — fixed white/dark contrast regardless of the card's text shade, since scannability needs guaranteed contrast. **No QR code on the Open Graph preview image** (see below) — that image only ever appears alongside an already-tappable link.

**Building the excerpt** (`buildCardAnswerExcerpt` in `src/lib/share/cardExcerpt.ts`) — every card is guaranteed at least one citation:
1. Strip the "Answer:" prefix, truncate right after the answer's first citation (`truncateAfterFirstCitation`) if that result fits within `MAX_EXCERPT_CHARS` (900 — sized from a full survey of every published `/q` answer's actual distance-to-first-citation, in all three languages).
2. If the citation lands too far in to fit, truncate instead at the last paragraph break within budget, falling back to a sentence boundary if no paragraph break falls in range (`truncateAtParagraphOrSentenceBoundary`).
3. If that truncation left the excerpt with no citation, splice in a fallback "Evidence:" block: first choice is the first entry of the answer's **Quotes** section (quote text + citation); if there's no Quotes section (or it doesn't parse), falls back to a bare citation pulled from the **References** section instead.
4. Render through the same `stripAnswerPrefix` → `renderMarkdown` → `applyCitations` pipeline every other assistant-message render path uses.

**Multi-language section headings** — the API emits different heading text per language for the Quotes/References sections the fallback reads (`QUOTES_HEADING_RE`/`REFERENCES_HEADING_RE` in `cardExcerpt.ts`; `citations.ts`'s `findFirstCitation` does the actual bracket-matching once inside a section, deliberately the same strict `[TITLE — DATE_ID: ¶refs]` pattern as `hasCitation`/`truncateAfterFirstCitation` rather than a loose `[...]` match, because a quoted sermon excerpt can itself contain other bracketed content — e.g. `[…]` marking words omitted mid-quote — that a loose match would misidentify as the citation):

| Language | Quotes heading | References heading |
|---|---|---|
| en | Quotes | References |
| es | Citas | Referencias |
| fr | Citations *(space before colon: "### Citations :")* | Références |

**Extending to a new language:** add that language's translations to both heading regexes in `cardExcerpt.ts`, and check `ANSWER_PREFIX` in `src/lib/utils/answerDedup.ts` and `EVIDENCE_PREFIX_RE` in `citations.ts` cover its "Answer:"/"Evidence:" translations too — all three are independent per-language word lists that must stay in sync whenever a language is added.

**Sharing the card (phones)** — where the browser can share files (`navigator.canShare({ files })`), "Download image" is replaced by **Share image**. The current card is drawn ahead of the tap — on open and 400 ms after any format/background/shade change — as a JPEG (`renderCardToJpeg`: 1× for the 1080×1920 portrait, 2× for landscape; a few hundred KB, where the 2× PNG was 3–7 MB, past X's 5 MB photo limit), and `navigator.share` is called straight from the tap with nothing awaited, because iOS refuses a share once the tap's activation has passed. There is one **Share image** button; `shareImageFile` in `src/lib/share/webShare.ts` (shared with the Family Altar's `AltarShareButton`, along with `detectWebShare`) holds the share-sheet rules. The chosen format decides what it sends: **WhatsApp** sends `{ files, text }` (caption = latest question + link); **Instagram** and **TikTok** send `{ files }` alone and copy the caption to the clipboard — the share sheet only lists apps that accept every item shared, and those two don't take text, so with a caption attached they never appear (a separate "Image only" button proved too easy to miss). TikTok gets a 1× PNG, the same file type as the Family Altar image TikTok accepts; the others a JPEG. Verify changes by stubbing `navigator.share` and comparing the payload with the altar's TikTok button, not just the image. Desktops without file sharing keep **Download image** (PNG, `renderCardToPng`). Same approach as the Family Altar share. **Images are never drawn by html-to-image** (`generateShareCard.ts`): on WebKit — every iPhone browser, Chrome included — it left the `<img>` background and logo out of its SVG snapshot, so cards came out as text on a blank scrim. Load/decode waits plus a double draw passed in Playwright's WebKit but still failed on a real iPhone, so the card is now composed on a canvas: an off-screen copy of the card with each `<img>` swapped for an empty same-size box is snapshotted (text, scrim, pills, QR only), the background photo is painted first with plain `ctx.drawImage` (object-fit cover), the snapshot goes on top, then the logo into its box. Don't reintroduce images into the html-to-image snapshot. Cards use light/dark backgrounds as JPEGs (the old 1.6 MB PNGs are deleted) and `public/logo-card.png` (128px) rather than the 1.4 MB `logo.png`.

**Share link** (`ShareModal`'s native link button, formerly "Share directly") is a **pure link-share** — `navigator.share({ title, text, url })`, no file — so the destination app (WhatsApp, iMessage, Telegram, Slack, etc.) renders its own rich, clickable link-preview card from the page's Open Graph metadata (see below). An app only shows that preview if it fetches it (WhatsApp channels and some Status posts don't), which is why the image share above exists. Only renders when `navigator.share` exists. `AbortError` (user backed out of the share sheet) is a silent no-op, not an error.

### Dynamic Open Graph preview images

`/share/[hash]`, `/[lang]/share/[hash]`, `/q/[slug]`, and `/[lang]/q/[slug]` each have their own `opengraph-image.tsx` (Next.js's dynamic-segment special-file convention, rendered via `next/og`'s `ImageResponse`/Satori) — a per-page title + plain-text excerpt preview, replacing the single generic static `src/app/opengraph-image.tsx` that used to apply to every URL. This is what actually renders when "Share link" (above) or any plain copy-link/paste-URL sharing happens.

Shared rendering logic lives in `src/lib/share/renderOgImage.tsx` — plain Satori-compatible JSX (inline styles only, same discipline `ShareCardTemplate.tsx` already follows: flexbox + absolute positioning + explicit pixel values, no Tailwind classes, no `dangerouslySetInnerHTML`). Each of the 4 route files just fetches its own data (`fetchShareByHash`/`fetchSharedMessages`, or `fetchSeoPage`) and calls it. Falls back to generic branding content (never a 500) when the share/slug isn't found. The background is a plain light gradient, not the patterned photo: the photo made the PNG ~460–480 KB, over the ~300 KB WhatsApp accepts for link-preview images (now ~95 KB).

The plain-text excerpt comes from `buildOgExcerptText()` in `cardExcerpt.ts` — shares `buildCardAnswerExcerpt`'s truncation/fallback-evidence logic (both now call an internal `buildExcerptWithEvidence` helper) but skips the `renderMarkdown`/`applyCitations` HTML step Satori can't render, stripping markdown syntax instead and leaving citation brackets as plain visible text.

**Important:** `q/[slug]/page.tsx` and `[lang]/q/[slug]/page.tsx`'s `generateMetadata` must NOT set an explicit `openGraph.images`/`twitter.images` — an explicit value there silently overrides Next's automatic file-convention detection of `opengraph-image.tsx` in the same route segment. (`share/[hash]/page.tsx` never set this explicitly, so no equivalent change was needed there.) The JSON-LD `image` field on the `/q/` pages is unaffected by this (JSON-LD isn't part of Next's Metadata API) and is set explicitly to the per-slug image URL (`${canonicalUrl}/opengraph-image`).

### Deletion semantics

`conversation_shares.conversation_id` has `on delete cascade` against `conversations` — deleting the source conversation cascades away every share row pointing at it, and the old links 404 immediately (the RPC lookups return no row).

## Account deletion (archive, never hard-delete)

Every user except the two admin accounts sees a low-key "Delete account" link under Sign out on `/profile`; it opens an inline panel that only enables the delete button once the user types their own email. `POST /api/account/delete` re-checks the session, refuses admin emails (403), re-checks the typed email, then:

1. Upserts `{ user_id, email }` into `archived_accounts` (RLS on, zero policies, `revoke all` from anon/authenticated — service-role only).
2. Calls `auth.admin.deleteUser(id, true)` — Supabase's **soft** delete. The `auth.users` row stays, so the `on delete cascade` FKs never fire and all conversations/messages/RAG rows/shares are kept; the email is scrambled and identities removed, so the same address can sign up again as a fresh, empty account; `deleted_at` is set. Irreversible.
3. Clears this browser's session cookies (`signOut({ scope: "local" })`).

**Never switch this to a plain `deleteUser(id)`** — the cascades would wipe the user's data, which the product decision says must be archived. (It would also fail outright for anyone who has ever shared a link: `conversation_shares.owner_id` references `auth.users` with no cascade, so a hard delete errors with "Database error deleting user" until their share rows are removed first.) Step 1 must stay before step 2: after the soft delete, `archived_accounts` is the only link from the archived data to an email.

Share links die with the account: `get_conversation_share` and `get_shared_messages` (migration `011_account_archive.sql`) join `auth.users` and require `deleted_at is null`, so an archived owner's `/share/[hash]` links 404 immediately, with no window between steps. Bulk email already skips `deleted_at` users (`recipients.ts`).

## Admin FAQ tools (add, edit, delete)

For the two admin accounts only (`isAdminEmail()`, re-checked in every route under `src/app/api/admin/faq/`). Design: `docs/superpowers/specs/2026-10-09-add-to-faq-design.md`.

- **Add to FAQ** — conversation three-dot menu (`ConversationSidebar` `onAddToFaq`, passed only for admins by `ChatShell`/`SeoShell`). `AddToFaqModal` (dynamic import) refuses conversations with more than one question, checks for duplicates on open (`/check`: same slug in any language, or same English question), calls the Model API's `POST /api/faq/translate` (`/prepare`: public title + `robust_query` in en/es/fr using the official corpora's terminology), generates each language with one `/api/chat` call with `response_mode: "faq"` (the API's FAQ model profile; same SSE events and `final` fields as chat) (`/generate`, sequential, per-language retry), lets the admin review/edit, then `/publish` inserts all three rows in one statement.
- **Guidance** — the Add-to-FAQ form's optional "Guidance for the answer" (≤2000 chars, `MAX_GUIDANCE_CHARS`) is sent as `faq_guidance` to `/api/faq/translate` (shapes the robust_query's search angles) and to every language's `/api/chat` (steers search and emphasis; the API keeps the evidence rules in charge and never mentions the notes). Used once — not stored.
- **Update Spanish & French** — `/api/admin/faq/sync-edit` → Model API `POST /api/faq/sync-edit`: proofreads only the changed parts of an English edit and applies the same change to the es/fr texts (es/fr answers are generated from their own corpora, so citations are localized by DATE_ID from each corpus, never translated); returns per-language `notes` for anything it couldn't apply. Saves nothing. In Add to FAQ's review step a banner offers it once the English differs from the last generated/synced English (`enBase`); in Edit FAQ (English pages only) it opens "Review all three languages" and **Save all three languages** saves en/es/fr (+ a group change) via `/update`. The route derives `faq_kind` and reads the current es/fr from the database when given a `slug`; otherwise takes `faq_kind` + draft `targets` from the dialog.
- **Publishing an edited English draft** runs the sync first: if the English differs from `enBase`, Publish ("Update Spanish & French and publish") calls `/sync-edit`, then publishes — unless the sync returned notes, in which case it stops in review so they're read. **Discard draft** (review step, with confirmation) drops the draft and returns to the question with its inputs kept.
- **Write it myself** — the question step's Answer switch: the admin types the English question and answer instead of generating. `/prepare` sends `keep_question: true`, so `/api/faq/translate` keeps the English question exactly as typed and only translates it (Generate from the sermons still reshapes it). Then one `/sync-edit` call **per language, in parallel** with `answer_before: ""` and that target's answer `""`: the API proofreads the whole English answer and writes the target in full, citations localized from that corpus (it always translates; notes only for a dropped citation/quotation). A failed language gets its own Retry. The route strips a leading "Respuesta:"/"Réponse:". No `/api/chat` call; rows get an empty `rag_context` (no passages panel) and `meta_title` from the question.
- **Add to FAQ from scratch** — the same `AddToFaqModal` without a `conversationId`, opened by the "Add to FAQ" button on `/profile` (admins only): it starts on an empty question field instead of loading a conversation, then the same group → generate (all three languages) → review → publish flow. Needed for Bible questions, which don't have to come from a chat.
- **Edit / Delete** — `FaqEditModal` on every `/q` page: `/update` edits one language; `/delete` removes every row with the slug (all languages).
- **Groups** (migrations `016_faq_groups.sql`, `017_faq_nature_kind.sql`; `src/lib/faq/groups.ts`): `faq_groups` (names en/es/fr, `kind`); `seo_cache.group_id` on every language row of a slug. Three kinds, each a section of the FAQ page:
  - `nature` — **Christianity Seen in Nature**, shown first: shows from nature and natural principles that God exists, for atheists/agnostics, **without quoting the Bible**. Several named groups. **Written only** — choosing a nature group in Add to FAQ forces Write it myself, and `/prepare` refuses it without `keep_question` (the Model API's `/api/chat` has no nature mode). All FAQs that were `bible` before migration 017 became `nature`.
  - `bible` — **Bible questions**: Scripture-first answers ending with a `### References` list of sermon citations. Several named groups; generated or written.
  - `doctrinal` — **Doctrinal Truths** (was "William Branham Doctrines"), last: exactly one group (partial unique index).
  The kind is the `faq_kind` sent to the Model API (`/api/faq/translate`, `/api/faq/sync-edit`, and `/api/chat` for doctrinal/bible) — decided server-side in `/prepare` from the chosen group, never trusted from the client. A new group is created in the nature or Bible section (`new_group_kind`; picker options "New group in …"), sends its English name as `group_name` and gets it back translated, editable in review, and is created by `/publish` together with the FAQ (removed again if the publish fails). `/move` changes an FAQ's group (all languages; the answer isn't regenerated). A nature or Bible group left empty — by deleting or moving its last FAQ — is deleted. Pickers list groups under their section (`SECTION_LABELS`).
- **FAQ page** (`FaqGroups`), titled **Questions of Faith** (es *Preguntas de fe*, fr *Questions de foi*; also the footer, sidebar and passages-header links) at the unchanged `/faq` address; `#bible-questions` anchors the Bible section: nature groups, then Bible groups (each in creation order, under their section heading), then the doctrinal group; each card shows its oldest question and opens to the rest; new questions go to the end of their group. A missing `group_id` counts as doctrinal; before migration 016 (`42703`/missing table) the page falls back to one doctrinal section.
- **Christianity Seen in Nature is a series** (`src/lib/faq/series.ts`, `seriesProgress.ts`, `components/seo/NatureSeries.tsx`, `SeriesNav.tsx`): read in order — parts are its groups (creation order), questions numbered continuously across parts (creation order). The FAQ page shows it as one numbered path (`NatureSeries`, anchor `#nature-series`), collapsed by default behind "Show the series: N parts, M questions" so the other sections stay in view (opens on the toggle or on arrival at `#nature-series`), with Start / "Continue with question N" and a check on questions this reader has opened. Each nature `/q` page gets `SeriesHeader` ("Part 2, question 5 of 9: …", plus "builds on the earlier ones · Start from question 1" when the reader hasn't read the previous one) and `SeriesNav` (Next in the series / Previous / end of series; the end, and the series page, add `SeriesChannelCta`, the WhatsApp channel invitation) in place of the generic Next link; the position is computed server-side (`fetchNatureSeriesPosition`). Reading progress is `localStorage` only (`nature-series-read`), read via `useSyncExternalStore` (null before hydration, so nothing flashes). `series.ts` stays hook-free because server pages import it. Colours: `--series-accent`, `--series-on-accent`, `--series-line` in `globals.css`. Order follows creation order, so a question can't yet be inserted mid-series. **Series page** `/faq/nature` (+ `/es/faq/nature`, `/fr/faq/nature`; `NatureSeriesPage`, `fetchNatureSeries`): only the series, always open (`NatureSeries standalone`), with "Share the series" (native share sheet, else copy link), "All questions" back to the FAQ, its own metadata (`lib/faq/seriesMetadata.ts`, kept out of `page.tsx` because Next rejects extra page exports) and link-preview image (`opengraph-image.tsx` → `lib/share/natureSeriesOgImage.tsx`, gradient + Newsreader, ~200 KB). This is the link to post: the FAQ section's "Open the series page" and every question's series line point to it. In the sitemap.
- **Bible follow-ups**: a chat started from a Bible or nature FAQ page (`SeoShell` follow-up, or `pending_seo_slug` after sign-in) stores `conversations.source_faq_kind` (`bible`/`nature`), and every turn of it sends `followup_kind: "bible"` to `/api/chat` (forwarded by the proxy) so it is answered with the Bible FAQ prompt instead of the sermon chat prompt. The kind comes from the page's group (`fetchFollowupKind` on the /q pages; `fetchSeoPageClient`'s `faq_groups(kind)` embed). On nature pages, and in chats started from them, a note under the chat box (`NATURE_FOLLOWUP_NOTE`, `ComposerNote`) says the first answer reasons from nature alone and follow-ups quote Scripture. `pending_seo_language` keeps the page's language for the post-sign-in lookup (one row per language shares a slug). Forked shares don't carry the kind.
- `src/lib/faq/entry.ts` holds the slug/meta/cleanup rules (same as `scripts/seed-seo.ts`); `src/lib/faq/modelApi.ts` is server-only (bearer key); `src/lib/faq/adminStore.ts` does all `seo_cache` writes with the service-role client.
- **All text is passed through `sanitizeForPostgres`** before writing: sermon passages from the API can contain NUL bytes, which Postgres rejects (this broke the first publish in testing).
- es/fr `meta_title` uses the localized question — the API's `query_summary` is English even for es/fr answers.
- **Listing every FAQ page** (sitemap, `llms.txt`, the build's page list) uses `fetchPublishedPageIndex` (slug, question, meta description, dates). Never select full `seo_cache` rows for all pages: `rag_context` is large and the query exceeds the database statement timeout (it once broke the sitemap and the deploy).
- Publish/update/delete expire the FAQ list cache tag; `sitemap.xml` is `force-dynamic`. (On Cloudflare no persistent incremental cache is configured, so nothing is cached there anyway.)

## Family Altar (daily devotional)

`/altar` (+ `/es/altar`, `/fr/altar`) shows the current Monday–Sunday week of devotionals, today open (today = the reader's local date, read via `useSyncExternalStore` so SSR never guesses it). English, Spanish and French are generated (`ALTAR_GENERATED_LANGUAGES` in `src/lib/altar/types.ts`, since 2026-11-17); an es/fr day without its own row offers "read in English". Entry points: amber row under New chat (sidebar + drawer), flame icon in the rail and the phone header, and `TodayAltarCard` on the empty chat (`ChatPanel` `welcomeExtra`).

- **Table** `family_altar_days` (migration `014_family_altar.sql`), PK `(day, language)`: public read only for `status = 'ready'` rows of weeks that have started — a week becomes public at Sunday 10:00 UTC, when its Monday begins in UTC+14 (migration `015_family_altar_publish_window.sql`); writes only via the service-role client. **Past days are never deleted** (every day has a shared link that must keep working); the page loads from the previous UTC week on, plus the linked day's week.
- **Verses**: `src/lib/altar/verses.ts` — 365 curated KJV references (all validated against bible-api.com). `defaultVerseFor(day)` walks the list with stride 97 (coprime with 365), so every verse is used once per 365 days and neighbouring days come from different books. Text comes at generation time from `bible.ts` `fetchPassage`: English = KJV from bible-api.com (`kjv.ts`), French = Louis Segond 1910 (`LSG`) and Spanish = Reina-Valera 1909 (`RV1909`) from getbible.net; the version is stored in `bible_version` and shown after the reference (never hard-code "KJV"). **es/fr follow the English row's verse for that day**, so all three languages read the same passage. Segond numbers some chapters differently from the KJV: Psalm titles are verses (offset = Segond's extra verse count vs the KJV chapter) and `LSG_OFFSETS` covers Ecclesiastes 12, Isaiah 9 and 64 — adding a verse to `verses.ts` means checking its chapter (Reina-Valera matches the KJV).
- **Reuse, never regenerate the same verse**: devotionals are kept for good, and `generateAndStoreDay` first copies the latest published devotional with the same `scripture_ref` and language (`reusedFrom` in the result) before calling the model — from the second year on, the cron makes no Model API calls. Admin **Regenerate** passes `reuse: false`. The admin tools on `/es/altar` and `/fr/altar` manage that language's days.
- **Generation**: `generate.ts` calls the Model API's devotional mode (`/api/chat`, `response_mode: "devotional"`, query `"<ref> (KJV): <text>"`) and reads the structured `final.devotional` (the SSE parser maps `devotional`/`parse_error`). `store.ts` `generateAndStoreDay` — **a day that is already published keeps its content if a regeneration fails** (only brand-new days are marked `failed`).
- **Cron**: `wrangler.jsonc` `main` is `custom-worker.ts` (OpenNext's generated worker + a `scheduled()` handler), `triggers.crons = ["0 12 * * *"]`. Each daily run calls `/api/altar/cron` in-process with the `CRON_SECRET` secret: fill missing days of the current week from today, generate next week's missing days. Published days are skipped, so most runs make no API calls; a failed day is retried the next day. Next week is generated in full on the first run of the current week.
- **Admin** (`isAdminEmail`, re-checked in `/api/admin/altar/*`): `AltarAdmin` on the page shows both weeks' status, "Generate N missing", and for the selected day Edit text / Regenerate / Change verse. A This week / Next week switch previews next week (loaded through `/api/admin/altar/week`, since RLS hides it from the public until it starts) so it can be reviewed before it goes live.
- **Sharing**: every day has its own page, `/altar/[day]` (+ `/[lang]/altar/[day]`), opened on that day's week with a "Go to today" link. `AltarShareButton` (by the date) leads with **share as image**: `/api/altar/image?day&lang&format=story|post` (1080×1920 for Status/Stories, 1080×1350 for channel/feed posts) is fetched when the menu opens (buttons stay disabled until it's ready) and handed to `navigator.share({ files, text })` — caption = title, verse, link; the link goes in `text`, not `url`, since some apps drop the file when `url` is set. (WhatsApp's iPhone Status can sit on "Preparing…" for a while with image + text, but it does post — tapping again posts a duplicate.) A third button, **TikTok**, shares the story image with **no text** and copies the caption to the clipboard (best-effort): the share sheet only lists apps that accept every item shared, and TikTok takes images/video but not text, so with a caption it never appears. TikTok has no web share link that carries an image. `share()` is called straight from the tap with nothing awaited first: iOS refuses it once the tap's activation has passed, and drawing an image takes ~2s. Without file sharing (most desktops) the same buttons download the PNG. Below that: link-only shares (WhatsApp / Facebook / X / Telegram / email, copy link, the native sheet), which rely on the link preview from `buildAltarDayMetadata` + `opengraph-image.tsx` — an app only shows that if it fetches the preview, which WhatsApp channels and some Status posts don't, hence image-first. All three images come from `renderAltarImage` in `renderAltarOgImage.tsx`: the verse in Newsreader (fetched from Google Fonts per render, subset to the drawn text) on a gradient whose colours rotate by weekday (`DAY_PALETTES`). Keep it gradient-only and the background in one wrapper div (Satori drops fragment children — that once made the PNG transparent): WhatsApp drops link-preview images over ~300 KB, and a photo made the OG image ~900 KB.
- **Call to action**: `AltarCta` ends the day view (after the devotion, before the previous/next-day buttons — outside the devotion so es/fr pages show it before "read in English") with a short WhatsApp-channel prompt and button (`WHATSAPP_CHANNEL_URL`); "Ask a question" (→ `/chat`, the sermon search) sits in the header on `sm`+ like the FAQ/About headers, and beside the WhatsApp button on phones, where the header has no room.
- **General-audience version** (`/altar/r`, `/fr/altar/r`, `/es/altar/r`, `+ /<day>`; `lib/altar/general.ts`): the same devotional for people who don't know Brother Branham, made at render time (no API or database change). `generalAltarRow` replaces his name ("Bro/Brother/Frère/Hermano Branham", articles and contractions included) with a phrase pair from `GENERAL_NAMES` — first mention "a man of God", later ones "the same preacher", the pair rotating by day so the readings don't always point to one figure — removes every "Evidence: [TITLE — DATE: ¶n]" citation, and drops the sermon quotes, references and The Table line. Filtered on the server in `AltarPage`, so the page never receives the original text. Not indexed (`noindex`, canonical to `/r`); own meta description (`GENERAL_META_DESCRIPTION`); share links, copied text and images (`/api/altar/image?…&v=r`) stay on `/r`; admin tools only on the regular page. **Sticky**: opening `/r` sets the cookie `altar-view=general`, and the middleware (`buildAltarViewRedirect`) then sends that reader's `/altar` and day links to the `/r` version (307; crawlers exempt). `?full` on the regular page shows it and clears the cookie. Everyone else (no `/r` visit) always gets the regular page. **Staff sharing**: for `isStaffEmail` accounts (any `@branhamsermons.ai`, plus the addresses in `STAFF_EMAILS` in `adminAllowlist.ts`) the regular page's Share menu has a Regular / General switch (`AltarShareButton` `generalUrl`); every option in the menu (images, link shares, copy, native sheet) follows it. Sharing doesn't set the sharer's own cookie.
- `custom-worker.ts` is excluded from `tsconfig.json` (it imports `.open-next/worker.js`, which only exists after `opennextjs-cloudflare build`). Verify config changes with `npx wrangler deploy --dry-run`.

## Links page

`/links` (+ `/es/links`, `/fr/links`; `LinksPage`, text in `src/lib/site/links.ts`) is the address in the social media bios, in place of Linktree, and matches the home page: the night-sky band with the logo, the WhatsApp channel first (the main way to stay connected), today's Family Altar verse (`TodayVerse`, same loader as `TodayAltarCard`), then one row per way in, in the home page's order (nature series, Stories from creation on YouTube, Bible Questions Answered, Ask the Bible, Search the sermons), the social icons (YouTube included) and an About link. `docs/linktree.md` lists every link.

## About page

`/about` (+ es/fr): the positioning lead as a serif standfirst (`leadIntro`) and a justified, hyphenated paragraph (the article's `lang` drives hyphenation), the old name as a small "Also known as" line, "Where to start" (one path per audience: exploring faith, studying the Bible, finding out about Brother Branham), the citation example, what it isn't (a church or a pastor; a replacement for the full sermons), and Stay connected (WhatsApp channel first, then email).

## Site footer and social links

`SiteFooter` (`src/components/site/SiteFooter.tsx`, en/es/fr; icons from `SocialIcons.tsx`, shared with About and the links page) closes the document-style pages — About, Family Altar, FAQ list — never the chat screen: page links (About, FAQ, Family Altar), a copyright line, and icon links for Contact us (mailto), WhatsApp channel, Instagram, Facebook, TikTok and X. Every official URL lives in `src/lib/site/social.ts`; change links there only. The FAQ pages' old "Need help? Email…" box was replaced by the footer's Contact us icon.

## Admin bulk email

An admin-only tool (`/admin/send-email`) that lets two hardcoded operator accounts compose one message and send it to every registered user whose saved `profiles.language` matches a selected language (en/es/fr), from a form that shows a live-recipient-count confirmation step before sending.

### Dual-gate access control

`isAdminEmail()` in `src/lib/email/adminAllowlist.ts` is the **single source of truth** for the two hardcoded addresses (`info@branhamsermons.ai`, `admin@branhamsermons.ai`) — never sourced from an env var or DB flag. It's checked **independently** in two places, neither trusting the other:
- `src/app/admin/send-email/page.tsx` — server-component redirect (`redirect("/login")` if signed out, `redirect("/chat")` if signed in but not an admin email).
- `src/app/api/admin/send-email/route.ts` — the API route re-checks and returns a 403 if the caller isn't an admin, since the page-level redirect is not itself an access boundary against a direct POST.

`src/lib/supabase/middleware.ts`'s protected-route list also includes `/admin` as defense-in-depth (redirects signed-out visitors to `/login`) — this is a third, coarser layer on top of the two above, not a replacement for either.

### Service-role client

`src/lib/supabase/admin.ts` exports `createAdminClient()`, a service-role Supabase client factory (bypasses RLS, used for `auth.admin.listUsers()`, which an RLS-scoped client can't call). **This must never be imported into client-side code** — it reads `SUPABASE_SERVICE_ROLE_KEY`, and pulling it into the browser bundle would leak that key. It's only ever instantiated inside the `/api/admin/send-email` route handler.

### Recipient resolution

`src/lib/email/recipients.ts`'s `resolveRecipients()` builds the send list by joining two independent sources (`profiles` has no email column):
- `buildEmailMap()` paginates `admin.auth.admin.listUsers()` until an **empty** page (not a short page — a short-page heuristic is fragile if a true last page happens to exactly fill the page size), filtering out any user missing `email`, unverified (`!email_confirmed_at`), banned (`banned_until` set), or soft-deleted (`deleted_at` set).
- A `profiles` query filtered by `language`, requested with `{ count: "exact" }` so the row count can be checked against the actual returned row count — if they diverge (e.g. Supabase's hosted API's default max-rows setting silently truncated the result), `resolveRecipients` throws rather than returning a partial list. A silent under-count here would mean a bulk send silently skips real recipients with no error surfaced anywhere.

### Personalization and sending

`src/lib/email/greeting.ts` is a pure module: `applyGreeting(bodyMarkdown, language, displayName)` strips a hand-typed leading salutation line in the target language (if the admin included one) and prepends a code-generated greeting (named if `displayName` is present, generic otherwise — Email-OTP signups have no `display_name`). The compose form's confirmation-modal preview runs the actual admin-composed body through this function with a placeholder name ("Sample Recipient") so what's shown before sending is the real personalized output, not the raw unprocessed textarea contents.

`src/lib/email/sendEmail.ts`'s `sendBulkEmail()` sends one message per recipient (never a shared `To` list) via Postmark's `/email/batch` endpoint, chunked to 500 messages per call, batches run **sequentially** (Cloudflare Workers caps simultaneous in-flight connections at 6 per invocation, and this path isn't latency-sensitive — no one is waiting on a streamed response). It also guards against Postmark returning a batch response array shorter than the request batch, counting any missing index as a failure rather than leaving that recipient uncounted.

The confirm-send button resets its confirmation checkbox back to unchecked on a failed send (forcing the admin to consciously re-confirm rather than immediately re-clicking a still-armed button) and the error banner explicitly calls out that the request may have partially completed.

Bulk sends use their own Postmark message stream, `BULK_MESSAGE_STREAM = "send-bulk-email"` (a constant in `sendEmail.ts`), separate from the `"outbound"` transactional stream the single-recipient `sendEmail()` (welcome email) uses. This is deliberate: Postmark can flag or suspend an account for sending bulk/marketing-shaped mail on a transactional stream, and keeping the streams separate means that risk can never take down the welcome email. Message streams are scoped per Postmark server — this stream must exist on the same server as `POSTMARK_SERVER_TOKEN`, not just any Postmark server on the account.

### Send history and the double-send guard

`admin_email_sends` (migration `010_admin_email_sends.sql`) is an audit-trail table, locked down the same way as `conversation_shares` — RLS enabled with zero policies (deny-all by default) plus an explicit `revoke all from anon, authenticated` — only the service-role client ever touches it, from inside the already-gated route.

`src/lib/email/sendHistory.ts` wraps every confirmed send:
- `startSend()` inserts a `sending` row before `sendBulkEmail()` is called, `completeSend()`/`failSend()` update it to `complete`/`failed` once the send resolves or throws.
- **Double-send guard**: a partial unique index, `create unique index ... on admin_email_sends (sender_user_id) where status = 'sending'`, makes "at most one in-flight send per admin" a database-enforced constraint, not just an application check — closing the race a plain check-then-insert would leave open between reading "is anything in flight" and writing the new row. `hasRecentInFlightSend()` is a fast, non-authoritative pre-check the route runs first (avoids the Postmark round-trip in the common case); `startSend()`'s unique-index conflict is the real enforcement.
- **Self-healing, not a lockout**: if a request crashes without ever reaching `completeSend`/`failSend` (a killed Worker, a dropped connection), its row is left at `status: 'sending'` — but `startSend()` treats a unique-index conflict against a row older than `IN_FLIGHT_WINDOW_MS` (5 minutes) as stale, reclaims it (marks it `failed`), and retries the insert once. A crashed request can only block its sender for that bounded window, never permanently. A conflict against a genuinely fresh row throws `SendInFlightError`, which the route turns into a 409.
- `completeSend()` is called in its own try/catch in the route: a failure to *record* a successful send must never surface as a false "the send failed" response to the admin — that would invite a real duplicate send on retry. The send having actually gone out takes priority over the audit write succeeding.

## Copying answers

`CopyButton` (`src/components/site/CopyButton.tsx`) under every chat answer (`MessageBubble`, so shares too), FAQ answer (`SeoShell`: question + answer + page link) and the Family Altar day ("Copy devotion": every section + the day's link). `copyMarkdown` (`src/lib/markdown/copyText.ts`) writes HTML from `renderMarkdown` plus plain text; citations stay as `[TITLE — DATE_ID: ¶n]` in both.

## Passage cards

The passages panel (chat `SourcesPanel` and doctrinal `/q` pages in `SeoShell`) shows **one card per sermon** (`components/chat/PassageCards.tsx`, parsing in `lib/markdown/ragCards.ts`): title, date id (`56-1001`, from the context's `YYYY-MM-DD`; the context carries no M/E suffix) and paragraph range, then the one-to-three-sentence window that shares the most words with the retrieval query (`bestExcerpt`, ≤320 chars, stems matched on their first five letters, en/es/fr stop words), matching words marked. "Read the N passages" opens every chunk retrieved from that sermon in the same card. Highlights are built as React elements from plain text (`markTerms`), never HTML. If the context isn't in the `### N. TITLE — YYYY-MM-DD` / `- ¶refs` shape, the card list falls back to the old markdown with n-gram highlighting.

**Laptop windows**: under 1280px the chat and `/q` sidebars start folded to the icon rail (they follow the window as it's resized); the passages column is `w-[36%]` (`min-w-[19rem]`); the guest notice (`AnonymousBanner`) is one slim row everywhere; on desktop the Full answer / Sermon quotes switch sits in the Home / Share bar rather than a row of its own.

## Passage n-gram highlighting

`src/lib/markdown/ngramHighlight.ts` (`applyNgramHighlights(html, query)`) highlights literal, contiguous word-overlap (3+ consecutive words, same order) between the retrieval query and each retrieved passage, in the Sources panel only — never in the chat answer panel, which already has its own citation-pill styling. Purely literal matching (NFKD diacritic-insensitive, lowercase, punctuation-agnostic via tokenization) — no stemming or semantic scoring, so many relevant passages will show no highlight at all when they were retrieved by dense/semantic search rather than keyword overlap. That's expected.

It's a post-processing pass over already-rendered HTML (same safety argument as `citations.ts`: the HTML comes only from our own `renderMarkdown`, never arbitrary external HTML), wired into the two independent places passage HTML is rendered:

- **Chat** (`SourcesPanel.tsx`): `applyNgramHighlights(renderMarkdown(postprocessRag(ragData.ragContext)), ragData.retrievalQuery)`.
- **SEO pages** (`SeoShell.tsx`): same shape, keyed on `SeoCacheRow.robust_query` (the query actually used to produce that page's cached `rag_context`) rather than the display `question`.

Note these two call sites are genuinely independent — `SeoShell.tsx` does not render through `SourcesPanel`, despite what an earlier version of this feature's design doc assumed. If either passage-rendering path changes, check whether the other needs the same change.

## Deployment (Cloudflare Workers via OpenNext)

`@opennextjs/cloudflare` builds the Next app into a single Worker bundle and writes assets to `.open-next/`. `wrangler.jsonc` points `main` at `.open-next/worker.js`.

```bash
# Standard build + deploy:
npm run deploy

# Local preview (workerd, with bindings):
npm run preview

# Build + upload but don't shift traffic:
npm run upload
```

Wrangler config (`wrangler.jsonc`):
- `name: "branham-web-app"`, `compatibility_date: "2025-03-01"`
- `compatibility_flags: ["nodejs_compat", "global_fetch_strictly_public"]`
- `assets.directory: ".open-next/assets"`, binding `ASSETS`
- `services.WORKER_SELF_REFERENCE → branham-web-app` (used for internal subrequests)
- Routes: `branhamsermons.ai/*` and `www.branhamsermons.ai/*` (zone `branhamsermons.ai`)

### Environment variables / secrets

| Name | Where | Purpose |
|---|---|---|
| `MODEL_API_BASE_URL` | wrangler vars / `.dev.vars` | Cloud Run URL of the Branham LLM API |
| `CHAT_API_BEARER_KEY` | **secret** (`wrangler secret put`) | Bearer for the API proxy. Server-only — never `NEXT_PUBLIC_*`. |
| `CRON_SECRET` | **secret** | Authorizes the scheduled Family Altar run (`custom-worker.ts` → `/api/altar/cron`). |
| `NEXT_PUBLIC_SUPABASE_URL` | wrangler vars | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | wrangler vars | Supabase anon key (RLS-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | **secret** | Server-side admin (welcome email trigger, cron tasks) |
| `POSTMARK_SERVER_TOKEN` | **secret** | Postmark API key |
| `POSTMARK_FROM_EMAIL` | wrangler vars | Sender address |
| `YOUTUBE_API_KEY` | **secret**, optional | YouTube Data API v3 key: ranks every channel upload by likes for the home page (without it, only the 15 newest from the RSS feed) |

Set secrets:
```bash
wrangler secret put CHAT_API_BEARER_KEY
wrangler secret put SUPABASE_SERVICE_ROLE_KEY
wrangler secret put POSTMARK_SERVER_TOKEN
```

After editing `wrangler.jsonc`, regenerate types: `npm run cf-typegen`.

### Build / runtime notes

- **No `export const runtime = 'edge'`** on individual routes — OpenNext does not support per-route runtime declarations; the whole app is one Worker.
- The `.open-next/` directory is generated; never commit by hand.
- The proxy route's response-stream construction (`route.ts`) is intentionally a manual `ReadableStream`; do not "simplify" it to `return new Response(upstream.body)` — pull-based forwarding is what guarantees the per-chunk SSE cadence the FE depends on.

## Reference

- Full design: `.cursor/rules/design_spec.md`
- SSE contract: `api_contract.md`
- Backend (the API this app calls): `/Users/emeraldhenry/Branham-LLM-AI-API/CLAUDE.md`
