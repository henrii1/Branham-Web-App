"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthGate";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { generateId, generateShareHash } from "@/lib/utils/ids";
import {
  createConversation,
  saveMessage,
  upsertRag,
  updateConversationAfterTurn,
  fetchConversations,
  fetchConversation,
  fetchMessages,
  fetchLatestRag,
  renameConversation,
  deleteConversation,
  createShare,
} from "@/lib/db/queries";
import type { Conversation } from "@/lib/chat/types";
import type { ConversationRow } from "@/lib/db/queries";
import { postprocessRag } from "@/lib/markdown/ragPostprocess";
import { buildCardAnswerExcerpt } from "@/lib/share/cardExcerpt";
import { TypewriterRenderer } from "./TypewriterRenderer";
import { PassageCards, passageCardsCopy } from "@/components/chat/PassageCards";
import { CopyButton } from "@/components/site/CopyButton";
import { faqPagePath, type FaqLanguage } from "@/lib/faq/entry";
import { stripAnswerPrefix } from "@/lib/utils/answerDedup";
import { postprocessChatResponse } from "@/lib/markdown/chatPostprocess";
import { LangSwitcher } from "./LangSwitcher";
import { LoginModal } from "@/components/chat/LoginModal";
import { ShareModal } from "@/components/chat/ShareModal";
import { OfflineModal } from "@/components/chat/OfflineModal";
import { ReferencePopover } from "@/components/chat/ReferencePopover";
import { ConversationSidebar } from "@/components/chat/ConversationSidebar";
import { AnonymousBanner } from "@/components/chat/AnonymousBanner";
import { SidebarRail } from "@/components/chat/SidebarRail";
import { useVoiceInput } from "@/lib/hooks/useVoiceInput";
import { isOfflineError } from "@/lib/utils/networkError";
import { getChatStrings } from "@/lib/i18n/chatStrings";
import { aboutHref } from "@/lib/about/content";
import { altarHref } from "@/lib/altar/strings";
import { isAdminEmail } from "@/lib/email/adminAllowlist";
import { natureFollowupNote, type FollowupFaqKind } from "@/lib/faq/groups";
import { ComposerNote } from "@/components/chat/Composer";
import type { SeriesPosition } from "@/lib/faq/series";
import { SeriesHeader, SeriesNav } from "./SeriesNav";
import dynamic from "next/dynamic";
import { FEATURES, SITE_URL } from "@/lib/site/site";
import { bibleQuestionsHref } from "@/lib/site/home";
const FaqEditModal = dynamic(
  () => import("@/components/admin/faq/FaqEditModal").then((m) => ({ default: m.FaqEditModal })),
  { ssr: false },
);
const AddToFaqModal = dynamic(
  () => import("@/components/admin/faq/AddToFaqModal").then((m) => ({ default: m.AddToFaqModal })),
  { ssr: false },
);

interface SeoShellProps {
  slug: string;
  question: string;
  answerMarkdown: string;
  ragContext: string;
  retrievalQuery: string;
  conversationSummary: string | null;
  /** Set on Bible and nature FAQs: follow-ups are answered from Scripture. */
  followupKind: FollowupFaqKind | null;
  /** Nature questions: their place in the Christianity Seen in Nature series. */
  series?: SeriesPosition | null;
  nextPage: { slug: string; question: string } | null;
  language: string;
  langHrefs: { en: string; es: string; fr: string };
}



function rowToConversation(row: ConversationRow): Conversation {
  return {
    id: row.id,
    title: row.title,
    conversationSummary: row.conversation_summary,
    updatedAt: row.updated_at,
  };
}

export function SeoShell({
  slug,
  question,
  answerMarkdown,
  ragContext,
  retrievalQuery,
  conversationSummary,
  followupKind,
  series = null,
  nextPage,
  language,
  langHrefs,
}: SeoShellProps) {
  const { user } = useAuth();
  // Admin-only tools (Add to FAQ). The API routes re-check on the server.
  const isAdmin = isAdminEmail(user?.email);
  const [faqConversationId, setFaqConversationId] = useState<string | null>(null);
  const [faqEditOpen, setFaqEditOpen] = useState(false);
  const router = useRouter();
  const isAnonymous = !user;

  const [showLoginModal, setShowLoginModal] = useState(false);
  const [shareModalUrl, setShareModalUrl] = useState<string | null>(null);
  const [shareModalHash, setShareModalHash] = useState<string>("");
  const [shareModalCard, setShareModalCard] = useState<{
    firstQuestion: string | null;
    latestQuestion: string;
    answerExcerptHtml: string;
  } | null>(null);
  const [shareModalError, setShareModalError] = useState(false);
  const [offlineModalOpen, setOfflineModalOpen] = useState(false);
  // Cached follow-up content so the offline-modal Retry button can re-run
  // the seed without the user having to retype.
  const pendingFollowUpRef = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<"chat" | "sources">(() => {
    if (typeof window === "undefined" || followupKind) return "chat";
    const stored = window.sessionStorage.getItem("branham-mobile-active-tab");
    return stored === "chat" || stored === "sources" ? stored : "chat";
  });
  // Bible and nature pages show only the answer (no passages panel or tab).
  const answerOnly = !!followupKind;
  const [seeding, setSeeding] = useState(false);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [drawerShouldRender, setDrawerShouldRender] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  // Laptop windows narrower than 1280px start with the sidebar folded to its
  // icon rail, so the answer (and passages) keep their room; it follows the
  // window as it's resized, and the reader can still open it.
  useEffect(() => {
    const narrow = window.matchMedia("(max-width: 1279px)");
    const apply = () => setSidebarCollapsed(narrow.matches);
    apply();
    narrow.addEventListener("change", apply);
    return () => narrow.removeEventListener("change", apply);
  }, []);

  // Imperative slider ref — animated via direct DOM writes, not React state.
  const mobileSliderRef = useRef<HTMLDivElement>(null);
  const isInitialSliderMount = useRef(true);
  const skipNextSliderSync = useRef(false);
  const swipeTouchStart = useRef<{ x: number; y: number } | null>(null);
  const swipeIsHorizontal = useRef<boolean | null>(null);
  const swipeDragX = useRef(0);
  const activeTabRef = useRef<"chat" | "sources">(activeTab);

  // ── Animated mobile drawer refs ─────────────────────────────────────
  const drawerCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerBackdropRef = useRef<HTMLDivElement>(null);
  const drawerTouchStartX = useRef<number | null>(null);
  const drawerDragX = useRef(0);

  const processedRag = postprocessRag(ragContext);

  // Defer rendering the Passages content to client-only so Googlebot's
  // raw-HTML pass doesn't see the verbatim sermon chunks — those chunks are
  // also published verbatim on table.branham.org and other Branham archives,
  // and that duplicate-content footprint blocks indexing of /q pages.
  // After hydration, this flips to true and the panel fills in exactly as
  // before — so the post-hydration view users see is unchanged.
  const [passagesMounted, setPassagesMounted] = useState(false);
  useEffect(() => {
    setPassagesMounted(true);
  }, []);

  const loadSidebarConversations = useCallback(async () => {
    if (!user) return;

    setConversationsLoading(true);
    try {
      const rows = await fetchConversations(user.id);
      setConversations(rows.map(rowToConversation));
    } catch (error) {
      console.error(error);
    } finally {
      setConversationsLoading(false);
    }
  }, [user]);

  // ── Load sidebar conversations (logged-in only) ─────────────────────
  useEffect(() => {
    if (!user) return;
    void loadSidebarConversations();
  }, [user, loadSidebarConversations]);

  const handleNewChat = useCallback(() => {
    router.push("/chat");
    setMobileDrawerOpen(false);
  }, [router]);

  const handleSelectConversation = useCallback(
    (id: string) => {
      router.push(`/chat/${id}`);
      setMobileDrawerOpen(false);
    },
    [router],
  );

  const handleRenameConversation = useCallback(
    async (id: string, newTitle: string) => {
      try {
        await renameConversation(id, newTitle);
        setConversations((prev) =>
          prev.map((conversation) =>
            conversation.id === id
              ? { ...conversation, title: newTitle }
              : conversation,
          ),
        );
      } catch (error) {
        console.error("Failed to rename conversation:", error);
      }
    },
    [],
  );

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      try {
        await deleteConversation(id);
        setConversations((prev) =>
          prev.filter((conversation) => conversation.id !== id),
        );
      } catch (error) {
        console.error("Failed to delete conversation:", error);
      }
    },
    [],
  );

  const handleShareConversation = useCallback(
    (id: string) => {
      if (!user) return;
      // Open the modal immediately with a client-generated hash/URL — see
      // the identical pattern (and rationale) in ChatShell.tsx.
      const shareHash = generateShareHash();
      const path =
        language === "en" ? `/share/${shareHash}` : `/${language}/share/${shareHash}`;
      setShareModalHash(shareHash);
      setShareModalCard(null);
      setShareModalError(false);
      setShareModalUrl(`${window.location.origin}${path}`);

      (async () => {
        try {
          const [msgs, rag, conv] = await Promise.all([
            fetchMessages(id),
            fetchLatestRag(id),
            fetchConversation(id),
          ]);
          if (msgs.length === 0) {
            setShareModalError(true);
            return;
          }
          const cutoff = msgs[msgs.length - 1].created_at;
          await createShare({
            id: generateId(),
            shareHash,
            conversationId: id,
            ownerId: user.id,
            language,
            cutoffCreatedAt: cutoff,
            titleSnapshot: conv?.title ?? null,
            ragContextSnapshot: rag?.rag_context ?? null,
            retrievalQuerySnapshot: rag?.retrieval_query ?? null,
            retrievalMetadataSnapshot: rag?.retrieval_metadata ?? null,
            conversationSummarySnapshot: conv?.conversation_summary ?? null,
          });

          const firstUserMsg = msgs.find((m) => m.role === "user") ?? null;
          const lastUserMsg = [...msgs].reverse().find((m) => m.role === "user");
          const lastAssistantMsg = [...msgs].reverse().find((m) => m.role === "assistant");
          const answerExcerptHtml = lastAssistantMsg
            ? buildCardAnswerExcerpt(lastAssistantMsg.content)
            : "";

          setShareModalCard({
            // Omit the muted "first question" line entirely for a
            // single-turn conversation — showing the same text twice
            // (once muted, once as the bold heading) reads as a mistake.
            firstQuestion:
              firstUserMsg && firstUserMsg.content !== lastUserMsg?.content
                ? firstUserMsg.content
                : null,
            latestQuestion: lastUserMsg?.content ?? "",
            answerExcerptHtml,
          });
        } catch (error) {
          console.error("Failed to create share:", error);
          setShareModalError(true);
        }
      })();
    },
    [user, language],
  );

  // ── Share SEO page ───────────────────────────────────────────────────
  // Unlike handleShareConversation, this does NOT call createShare() and
  // writes no conversation_shares row — the /q/[slug] page is already a
  // public, permanent URL, so the "share" is just that canonical link plus
  // a card preview built directly from the page's own props.
  const handleShareSeoPage = useCallback(() => {
    const langPrefix = language === "en" ? "" : `/${language}`;
    const url = `${window.location.origin}${langPrefix}/q/${slug}`;
    setShareModalHash(slug);
    setShareModalError(false);
    setShareModalCard({
      firstQuestion: null,
      latestQuestion: question,
      answerExcerptHtml: buildCardAnswerExcerpt(answerMarkdown),
    });
    setShareModalUrl(url);
  }, [language, slug, question, answerMarkdown]);

  // Keep activeTabRef in sync and persist to sessionStorage so refresh restores the tab.
  useEffect(() => {
    activeTabRef.current = activeTab;
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("branham-mobile-active-tab", activeTab);
    }
  }, [activeTab]);

  // Sync slider position imperatively when tab changes (tap or swipe commit).
  // Skip when triggered by a swipe commit — the imperative animation already ran.
  useEffect(() => {
    const el = mobileSliderRef.current;
    if (!el) return;
    if (skipNextSliderSync.current) {
      skipNextSliderSync.current = false;
      return;
    }
    const target = activeTab === "sources" ? "translateX(-50%)" : "translateX(0%)";
    if (isInitialSliderMount.current) {
      isInitialSliderMount.current = false;
      el.style.transition = "none";
      el.style.transform = target;
      return;
    }
    el.style.transition = "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.transform = target;
  }, [activeTab]);

  const openMobileDrawer = useCallback(() => {
    if (drawerCloseTimerRef.current) {
      clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    setDrawerShouldRender(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setMobileDrawerOpen(true)),
    );
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
    drawerCloseTimerRef.current = setTimeout(() => {
      setDrawerShouldRender(false);
      drawerCloseTimerRef.current = null;
    }, 260);
  }, []);

  // ── Imperative swipe handlers — zero React re-renders during drag ────
  const handleSwipeTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeTouchStart.current = { x: t.clientX, y: t.clientY };
    swipeIsHorizontal.current = null;
    swipeDragX.current = 0;
    const el = mobileSliderRef.current;
    if (el) el.style.transition = "none";
  }, []);

  const handleSwipeTouchMove = useCallback((e: React.TouchEvent) => {
    const el = mobileSliderRef.current;
    if (!swipeTouchStart.current || !el) return;
    const t = e.touches[0];
    const dx = t.clientX - swipeTouchStart.current.x;
    const dy = t.clientY - swipeTouchStart.current.y;

    if (swipeIsHorizontal.current === null) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        swipeIsHorizontal.current = Math.abs(dx) > Math.abs(dy);
      }
      return;
    }
    if (!swipeIsHorizontal.current) return;

    const clamped =
      activeTabRef.current === "chat" ? Math.min(0, dx) : Math.max(0, dx);
    swipeDragX.current = clamped;
    const base = activeTabRef.current === "sources" ? "-50%" : "0%";
    el.style.transform = `translateX(calc(${base} + ${clamped}px))`;
  }, []);

  const handleSwipeTouchEnd = useCallback(() => {
    const el = mobileSliderRef.current;
    const startX = swipeTouchStart.current?.x ?? Infinity;
    swipeTouchStart.current = null;
    const dx = swipeDragX.current;
    swipeDragX.current = 0;
    const wasHorizontal = swipeIsHorizontal.current === true;
    swipeIsHorizontal.current = null;

    if (!el) return;
    el.style.transition = "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)";

    // Right-swipe from the left edge opens the drawer.
    if (wasHorizontal && dx > 60 && startX < 44 && activeTabRef.current === "chat") {
      el.style.transform = "translateX(0%)";
      openMobileDrawer();
      return;
    }

    if (!wasHorizontal || Math.abs(dx) <= 60) {
      el.style.transform =
        activeTabRef.current === "sources" ? "translateX(-50%)" : "translateX(0%)";
      return;
    }

    if (dx < 0 && activeTabRef.current === "chat") {
      el.style.transform = "translateX(-50%)";
      skipNextSliderSync.current = true;
      setActiveTab("sources");
    } else if (dx > 0 && activeTabRef.current === "sources") {
      el.style.transform = "translateX(0%)";
      skipNextSliderSync.current = true;
      setActiveTab("chat");
    } else {
      el.style.transform =
        activeTabRef.current === "sources" ? "translateX(-50%)" : "translateX(0%)";
    }
  }, []);

  // ── Animated drawer touch handlers ──────────────────────────────────
  const handleDrawerTouchStart = useCallback((e: React.TouchEvent) => {
    drawerTouchStartX.current = e.touches[0].clientX;
    drawerDragX.current = 0;
    const el = drawerPanelRef.current;
    const bd = drawerBackdropRef.current;
    if (el) el.style.transition = "none";
    if (bd) bd.style.transition = "none";
  }, []);

  const handleDrawerTouchMove = useCallback((e: React.TouchEvent) => {
    if (drawerTouchStartX.current === null) return;
    const dx = e.touches[0].clientX - drawerTouchStartX.current;
    const clamped = Math.min(0, dx);
    drawerDragX.current = clamped;
    const el = drawerPanelRef.current;
    if (el) el.style.transform = `translateX(${clamped}px)`;
    const bd = drawerBackdropRef.current;
    if (bd) bd.style.opacity = `${Math.max(0, 0.4 * (1 + clamped / 288))}`;
  }, []);

  const handleDrawerTouchEnd = useCallback(() => {
    const dx = drawerDragX.current;
    drawerDragX.current = 0;
    drawerTouchStartX.current = null;
    const el = drawerPanelRef.current;
    const bd = drawerBackdropRef.current;
    if (!el) return;
    el.style.transition = "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)";
    if (dx < -60) {
      el.style.transform = "translateX(-100%)";
      if (bd) { bd.style.transition = "opacity 0.25s"; bd.style.opacity = "0"; }
      closeMobileDrawer();
    } else {
      el.style.transform = "translateX(0)";
      if (bd) { bd.style.transition = "opacity 0.25s"; bd.style.opacity = "0.4"; }
    }
  }, [closeMobileDrawer]);

  const handleComposerFocus = useCallback(() => {
    if (isAnonymous) {
      localStorage.setItem("pending_seo_slug", slug);
      localStorage.setItem("pending_seo_language", language);
      setShowLoginModal(true);
    }
  }, [isAnonymous, slug, language]);

  const handleFollowUp = useCallback(
    async (content: string) => {
      if (isAnonymous) {
        setShowLoginModal(true);
        return;
      }
      if (seeding || !user) return;
      pendingFollowUpRef.current = content;
      setSeeding(true);

      try {
        const convId = generateId();
        const userMsgId = generateId();
        const assistantMsgId = generateId();

        await createConversation(convId, user.id, question, followupKind);
        await saveMessage(userMsgId, convId, user.id, "user", question);
        await saveMessage(assistantMsgId, convId, user.id, "assistant", answerMarkdown);
        await Promise.all([
          upsertRag(convId, postprocessRag(ragContext), question),
          updateConversationAfterTurn(convId, conversationSummary),
        ]);

        localStorage.setItem(
          "seo_followup",
          JSON.stringify({ conversationId: convId, query: content, language }),
        );
        pendingFollowUpRef.current = null;
        router.push(`/chat/${convId}`);
      } catch (err) {
        console.error("Failed to seed conversation from SEO:", err);
        setSeeding(false);
        if (isOfflineError(err)) {
          setOfflineModalOpen(true);
        }
      }
    },
    [isAnonymous, user, seeding, question, answerMarkdown, ragContext, conversationSummary, followupKind, language, router],
  );

  const handleOfflineRetry = useCallback(() => {
    const content = pendingFollowUpRef.current;
    setOfflineModalOpen(false);
    if (!content) return;
    void handleFollowUp(content);
  }, [handleFollowUp]);

  const handleOfflineDismiss = useCallback(() => {
    setOfflineModalOpen(false);
    pendingFollowUpRef.current = null;
  }, []);

  const strings = getChatStrings(language);
  // Copy: the question, the answer with its citations, and the page link.
  const copyFaqMarkdown = () =>
    `## ${question}\n\n${postprocessChatResponse(stripAnswerPrefix(answerMarkdown))}\n\n${SITE_URL}${faqPagePath(slug, (language === "es" || language === "fr" ? language : "en") as FaqLanguage)}`;
  const faqHref = FEATURES.doctrinalFaq ? (language === "en" ? "/faq" : `/${language}/faq`) : bibleQuestionsHref(language);
  const aboutPageHref = aboutHref(language);
  const altarPageHref = altarHref(language);

  return (
    <div className="app-screen flex h-dvh bg-background">
      {/* ── Desktop sidebar ── */}
      <aside
        className={`hidden flex-shrink-0 border-r border-zinc-200 transition-[width] duration-200 lg:block dark:border-zinc-800 ${
          sidebarCollapsed ? "w-16" : "w-72"
        }`}
      >
        {sidebarCollapsed ? (
          <SidebarRail
            user={user ?? null}
            onExpand={() => setSidebarCollapsed(false)}
            onNewChat={handleNewChat}
            aboutHref={aboutPageHref}
            altarHref={altarPageHref}
            aboutLabel={strings.aboutLink}
            altarLabel={strings.altarLink}
          />
        ) : (
          <ConversationSidebar
            user={user ?? null}
            conversations={conversations}
            activeConversationId=""
            isLoading={conversationsLoading}
            onNewChat={handleNewChat}
            onSelectConversation={handleSelectConversation}
            onRenameConversation={handleRenameConversation}
            onDeleteConversation={handleDeleteConversation}
            onShareConversation={handleShareConversation}
            onAddToFaq={isAdmin ? setFaqConversationId : undefined}
            onCollapse={() => setSidebarCollapsed(true)}
            strings={strings}
            faqHref={faqHref}
            aboutHref={aboutPageHref}
            altarHref={altarPageHref}
          />
        )}
      </aside>

      {/* ── Mobile drawer overlay ── */}
      {drawerShouldRender && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          style={{ pointerEvents: mobileDrawerOpen ? "auto" : "none" }}
          aria-hidden={!mobileDrawerOpen}
        >
          <div
            ref={drawerBackdropRef}
            className="absolute inset-0 bg-black"
            style={{
              opacity: mobileDrawerOpen ? 0.4 : 0,
              transition: "opacity 0.25s",
            }}
            onClick={closeMobileDrawer}
            aria-hidden="true"
          />
          <div
            ref={drawerPanelRef}
            className="relative z-50 h-full w-72 shadow-xl"
            style={{
              transform: mobileDrawerOpen ? "translateX(0)" : "translateX(-100%)",
              transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
              touchAction: "pan-y",
            }}
            onTouchStart={handleDrawerTouchStart}
            onTouchMove={handleDrawerTouchMove}
            onTouchEnd={handleDrawerTouchEnd}
            onTouchCancel={handleDrawerTouchEnd}
          >
            <ConversationSidebar
              user={user ?? null}
              conversations={conversations}
              activeConversationId=""
              isLoading={conversationsLoading}
              onNewChat={handleNewChat}
              onSelectConversation={handleSelectConversation}
              onRenameConversation={handleRenameConversation}
              onDeleteConversation={handleDeleteConversation}
              onShareConversation={handleShareConversation}
            onAddToFaq={isAdmin ? setFaqConversationId : undefined}
              onClose={closeMobileDrawer}
              strings={strings}
              faqHref={faqHref}
              aboutHref={aboutPageHref}
            altarHref={altarPageHref}
            />
          </div>
        </div>
      )}

      {/* ── Main area ── */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* ── Mobile header ── */}
        <header className="flex flex-col border-b border-zinc-200 bg-[var(--surface-base)] lg:hidden dark:border-zinc-800">
          <div className="flex items-center justify-between gap-3 px-3 py-2.5">
            <button
              type="button"
              onClick={openMobileDrawer}
              className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              aria-label="Open menu"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              </svg>
            </button>

            <BrandLogo href="/" size={30} nameClassName="text-sm" />

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleShareSeoPage}
                className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                aria-label={strings.shareAction}
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.769-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z"
                  />
                </svg>
              </button>
              <LangSwitcher current={language as "en" | "es" | "fr"} hrefs={langHrefs} />
            </div>
          </div>

          {!answerOnly && <nav
            className="flex border-t border-zinc-100 dark:border-zinc-800"
            role="tablist"
            aria-label="SEO panels"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "chat"}
              onClick={() => setActiveTab("chat")}
              className={`flex-1 py-2 text-center text-xs font-medium transition-colors ${
                activeTab === "chat"
                  ? "border-b-2 border-zinc-900 text-foreground dark:border-zinc-100"
                  : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
              }`}
            >
              Answer
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "sources"}
              onClick={() => setActiveTab("sources")}
              className={`flex-1 py-2 text-center text-xs font-medium transition-colors ${
                activeTab === "sources"
                  ? "border-b-2 border-zinc-900 text-foreground dark:border-zinc-100"
                  : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
              }`}
            >
              Passages
            </button>
          </nav>}
        </header>

        {/* ── Anonymous banner (desktop only) ── */}
        {isAnonymous && (
          <div className="hidden lg:block">
            <AnonymousBanner strings={strings} faqHref={faqHref} />
          </div>
        )}

        {/* ── Desktop share bar ── */}
        <div className="hidden items-center justify-between border-b border-zinc-200 bg-[var(--surface-base)] px-4 py-2 lg:flex dark:border-zinc-800">
          <Link
            prefetch={false}
            href={language === "es" || language === "fr" ? `/${language}` : "/"}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6-6 6 6 6" />
            </svg>
            {strings.homeLink}
          </Link>
          <button
            type="button"
            onClick={handleShareSeoPage}
            aria-label={strings.shareAction}
            title={strings.shareAction}
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.769-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z"
              />
            </svg>
          </button>
        </div>

        {/* ── Desktop: the answer, with the passages in a column on the right
            for doctrinal pages. Bible and nature pages have no passages
            panel: the answer takes the whole width. ── */}
        <div className="hidden min-h-0 flex-1 overflow-hidden lg:flex">
          <div className="min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--surface-chat)]">
            <div className="mx-auto flex h-full w-full max-w-4xl flex-col overflow-y-auto px-5 py-6 xl:max-w-[56rem]">
              {series && <SeriesHeader slug={slug} series={series} language={language} />}
              <div className="mb-4 flex items-start justify-between gap-4">
                <h1 className="font-display text-2xl text-foreground lg:text-3xl">
                  {question}
                </h1>
                <div className="flex shrink-0 items-center gap-2 pt-1">
                  {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setFaqEditOpen(true)}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z" />
                    </svg>
                    Edit
                  </button>
                  )}
                  <LangSwitcher current={language as "en" | "es" | "fr"} hrefs={langHrefs} />
                </div>
              </div>
              <div data-message-lang={language}>
                <TypewriterRenderer markdown={answerMarkdown} />
              </div>
              <CopyButton className="-ml-2 mt-3" language={language} getMarkdown={copyFaqMarkdown} />
              {series ? <SeriesNav series={series} language={language} /> : <NextQuestionLink nextPage={nextPage} language={language} />}
            </div>
          </div>
          {!answerOnly && (
            <aside className="w-[36%] max-w-[34rem] min-w-[19rem] shrink-0 overflow-hidden border-l border-zinc-200 dark:border-zinc-800">
            <div className="flex h-full flex-col bg-[var(--surface-sources)]">
              <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  Passages
                </h2>
                <Link
                  href={faqHref}
                  className="text-xs font-medium text-zinc-500 transition-colors hover:text-foreground"
                >
                  {strings.popularQuestions}
                </Link>
              </div>
              <div className="flex-1 overflow-y-auto">
                {passagesMounted && <PassageCards context={processedRag} query={retrievalQuery} copy={passageCardsCopy(language)} />}
              </div>
            </div>
            </aside>
          )}
        </div>

        {/* ── Mobile: sliding tab panels ── */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
          {isAnonymous && <AnonymousBanner strings={strings} faqHref={faqHref} />}

          <div className="relative flex-1 overflow-hidden">
            <div
              ref={mobileSliderRef}
              style={{
                display: "flex",
                width: "200%",
                height: "100%",
                willChange: "transform",
                touchAction: "pan-y",
              }}
              // Bible and nature pages have no passages tab to swipe to.
              onTouchStart={answerOnly ? undefined : handleSwipeTouchStart}
              onTouchMove={answerOnly ? undefined : handleSwipeTouchMove}
              onTouchEnd={answerOnly ? undefined : handleSwipeTouchEnd}
              onTouchCancel={answerOnly ? undefined : handleSwipeTouchEnd}
            >
              {/* Answer / Chat panel
                  Outer wrapper is overflow:hidden so the browser skips scroll
                  detection on the slider's direct child — matching ChatShell's
                  panel structure. Scroll happens on the inner div. */}
              <div style={{ width: "50%", height: "100%", overflow: "hidden" }}>
                <div className="h-full overflow-y-auto bg-[var(--surface-chat)]">
                  <div className="px-4 py-5">
                    {/* Rendered as h2 visually identical to an h1: the desktop
                        branch already carries the page's single semantic h1.
                        Both branches sit in the DOM simultaneously (the other
                        is CSS-hidden), so demoting this avoids two h1s. */}
                    {isAdmin && (
                      <div className="mb-3 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setFaqEditOpen(true)}
                    className="flex h-8 items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z" />
                    </svg>
                    Edit
                  </button>
                      </div>
                    )}
                    {series && <SeriesHeader slug={slug} series={series} language={language} />}
                    <h2 className="font-display mb-4 text-2xl text-foreground">
                      {question}
                    </h2>
                    <div data-message-lang={language}>
                      <TypewriterRenderer markdown={answerMarkdown} />
                    </div>
                    <CopyButton className="-ml-2 mt-3" language={language} getMarkdown={copyFaqMarkdown} />
                    {series ? <SeriesNav series={series} language={language} /> : <NextQuestionLink nextPage={nextPage} language={language} />}
                  </div>
                </div>
              </div>
              {/* Sources panel — same outer/inner scroll split */}
              <div style={{ width: "50%", height: "100%", overflow: "hidden" }}>
                <div className="h-full overflow-y-auto bg-[var(--surface-sources)]">
                  {passagesMounted && <PassageCards context={processedRag} query={retrievalQuery} copy={passageCardsCopy(language)} />}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Composer ── */}
        <SeoComposer
          onFocus={handleComposerFocus}
          onSubmit={handleFollowUp}
          disabled={seeding}
          isAnonymous={isAnonymous}
          language={language}
          note={followupKind === "nature" ? natureFollowupNote(language) : undefined}
        />
      </div>

      {/* ── Login modal ── */}
      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          seoSlug={slug}
        />
      )}

      {/* ── Edit this FAQ page (admin only) ── */}
      {isAdmin && faqEditOpen && (
        <FaqEditModal
          slug={slug}
          language={(language === "es" || language === "fr" ? language : "en")}
          question={question}
          answerMarkdown={answerMarkdown}
          onClose={() => setFaqEditOpen(false)}
        />
      )}

      {/* ── Add to FAQ (admin only) ── */}
      {isAdmin && faqConversationId && (
        <AddToFaqModal
          conversationId={faqConversationId}
          onClose={() => setFaqConversationId(null)}
        />
      )}

      {/* ── Share modal ── */}
      {shareModalUrl && (
        <ShareModal
          onClose={() => {
            setShareModalUrl(null);
            setShareModalCard(null);
            setShareModalHash("");
            setShareModalError(false);
          }}
          strings={strings}
          shareUrl={shareModalUrl}
          shareHash={shareModalHash}
          cardReady={!!shareModalCard}
          shareError={shareModalError}
          firstQuestion={shareModalCard?.firstQuestion ?? null}
          latestQuestion={shareModalCard?.latestQuestion ?? ""}
          answerExcerptHtml={shareModalCard?.answerExcerptHtml ?? ""}
        />
      )}

      {/* ── Offline modal ── */}
      {offlineModalOpen && (
        <OfflineModal
          onRetry={handleOfflineRetry}
          onDismiss={handleOfflineDismiss}
        />
      )}

      {/* ── Sermon-reference tooltip (clickable citation pills) ── */}
      <ReferencePopover />
    </div>
  );
}

// ── Simplified composer for SEO pages ────────────────────────────────

interface SeoComposerProps {
  onFocus: () => void;
  onSubmit: (content: string) => void;
  disabled: boolean;
  isAnonymous: boolean;
  language: string;
  note?: string;
}

const COMPOSER_PLACEHOLDERS: Record<string, { anonymous: string; starting: string; ask: string }> = {
  en: { anonymous: "Sign up to ask a follow-up…", starting: "Starting conversation…", ask: "Ask a follow-up question…" },
  fr: { anonymous: "Inscrivez-vous pour poser une question de suivi…", starting: "Ouverture de la conversation…", ask: "Posez une question de suivi…" },
  es: { anonymous: "Regístrese para hacer una pregunta de seguimiento…", starting: "Iniciando la conversación…", ask: "Haga una pregunta de seguimiento…" },
};

function SeoComposer({ onFocus, onSubmit, disabled, isAnonymous, language, note }: SeoComposerProps) {
  const ph = COMPOSER_PLACEHOLDERS[language] ?? COMPOSER_PLACEHOLDERS.en;
  const [value, setValue] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isAnonymous) {
      onFocus();
      return;
    }
    const trimmed = value.trim();
    if (!trimmed || disabled) return;
    onSubmit(trimmed);
    setValue("");
    setInterimTranscript("");
  };

  const { isSupported, isRecording, startRecording, stopRecording } =
    useVoiceInput({
      onInterimResult: useCallback((transcript: string) => {
        setInterimTranscript(transcript);
      }, []),
      onFinalResult: useCallback((transcript: string) => {
        setInterimTranscript("");
        setValue((prev) => {
          const base = prev.trimEnd();
          return base ? `${base} ${transcript}` : transcript;
        });
      }, []),
    });

  const displayValue = interimTranscript
    ? value.trimEnd()
      ? `${value.trimEnd()} ${interimTranscript}`
      : interimTranscript
    : value;

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-zinc-200 bg-[var(--surface-base)] px-4 py-3 dark:border-zinc-800"
    >
      <div className="mx-auto flex max-w-4xl items-center gap-2 xl:max-w-[56rem]">
        <input
          type="text"
          value={displayValue}
          onChange={(e) => {
            if (isRecording) return;
            setValue(e.target.value);
          }}
          onFocus={isAnonymous ? onFocus : undefined}
          placeholder={
            isAnonymous ? ph.anonymous : disabled ? ph.starting : ph.ask
          }
          disabled={disabled}
          readOnly={isAnonymous}
          className={`flex-1 rounded-2xl border bg-[var(--surface-soft)] px-4 py-3 text-sm text-foreground outline-none transition-colors placeholder:text-zinc-400 disabled:opacity-50 ${
            isRecording
              ? "border-red-400 bg-red-50 focus:border-red-400 dark:bg-red-950/20 dark:border-red-600"
              : "border-zinc-200 focus:border-zinc-400 focus:bg-[var(--surface-base)] dark:border-zinc-700 dark:focus:border-zinc-500"
          }`}
        />

        {/* Microphone button — hidden when browser doesn't support it */}
        {isSupported && !isAnonymous && (
          <button
            type="button"
            onClick={isRecording ? stopRecording : startRecording}
            disabled={disabled}
            className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              isRecording
                ? "bg-red-600 text-white hover:bg-red-700 dark:bg-red-500 dark:hover:bg-red-400"
                : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
            }`}
            aria-label={isRecording ? "Stop recording" : "Use voice input"}
          >
            {isRecording ? (
              <span className="relative flex h-3 w-3 items-center justify-center">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
            ) : (
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.75}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 0 1 6 0v8.25a3 3 0 0 1-3 3Z"
                />
              </svg>
            )}
          </button>
        )}

        <button
          type="submit"
          disabled={disabled || (!value.trim() && !isAnonymous)}
          className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl bg-[var(--home-meadow)] text-white transition-colors hover:bg-[#265a39] disabled:opacity-40 dark:bg-[var(--home-leaf)] dark:text-[var(--home-night)] dark:hover:bg-[#a6d2b2]"
          aria-label="Send"
        >
          <svg
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"
            />
          </svg>
        </button>
      </div>
      {note && <ComposerNote text={note} />}
    </form>
  );
}

// ── Inline next-question link ───────────────────────────────────────
// Internal cross-link to the next /q page (chronological by created_at).
// Rendered at the bottom of the answer column on both desktop and mobile
// layouts so Googlebot sees a peer-to-peer link out of each leaf page.

interface NextQuestionLinkProps {
  nextPage: { slug: string; question: string } | null;
  language: string;
}

function NextQuestionLink({ nextPage, language }: NextQuestionLinkProps) {
  if (!nextPage) return null;
  const href = language === "en" ? `/q/${nextPage.slug}` : `/${language}/q/${nextPage.slug}`;
  return (
    <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <Link
        href={href}
        className="group inline-flex items-baseline gap-1.5 text-xs text-zinc-500 transition-colors hover:text-foreground dark:text-zinc-400"
      >
        <span className="font-medium uppercase tracking-wide">Next</span>
        <span className="text-zinc-700 group-hover:text-foreground dark:text-zinc-300">
          {nextPage.question}
        </span>
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
