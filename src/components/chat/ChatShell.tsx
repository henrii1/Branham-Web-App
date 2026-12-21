"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import Link from "next/link";
import { useAuth } from "@/components/auth/AuthGate";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { generateId, generateShareHash } from "@/lib/utils/ids";
import { processSSEStream } from "@/lib/sse/parser";
import { stripAnswerPrefix } from "@/lib/utils/answerDedup";
import { stripParagraphLetterSuffixes } from "@/lib/markdown/citations";
import { postprocessRag } from "@/lib/markdown/ragPostprocess";
import { forkConversationFromShare } from "@/lib/chat/forkFromShare";
import { buildCardAnswerExcerpt } from "@/lib/share/cardExcerpt";
import { isOfflineError } from "@/lib/utils/networkError";
import {
  fetchConversations,
  fetchConversation,
  fetchMessages,
  fetchLatestRag,
  fetchUserLanguage,
  updateUserLanguage,
  createConversation,
  saveMessage,
  upsertRag,
  updateConversationAfterTurn,
  renameConversation,
  deleteConversation,
  fetchSeoPageClient,
  createShare,
} from "@/lib/db/queries";
import type {
  Message,
  RagData,
  StreamingStatus,
  Conversation,
  AnswerViewMode,
} from "@/lib/chat/types";
import type { MessageRow, RagRow } from "@/lib/db/queries";

import { ConversationSidebar } from "./ConversationSidebar";
import { SourcesPanel } from "./SourcesPanel";
import { ChatPanel } from "./ChatPanel";
import { AnswerViewToggle } from "./AnswerViewToggle";
import { Composer } from "./Composer";
import { AnonymousBanner } from "./AnonymousBanner";
import { SensitiveUseBanner } from "./SensitiveUseBanner";
import dynamic from "next/dynamic";
import { LoginModal } from "./LoginModal";
import { ShareModal } from "./ShareModal";
import { OfflineModal } from "./OfflineModal";
import { SwipeAffordance } from "./SwipeAffordance";
import { ReferencePopover } from "./ReferencePopover";
import { WelcomeEmailTrigger } from "./WelcomeEmailTrigger";
import { SidebarRail } from "./SidebarRail";
import { getChatStrings } from "@/lib/i18n/chatStrings";
import { aboutHref } from "@/lib/about/content";
import { altarHref } from "@/lib/altar/strings";
import { isAdminEmail } from "@/lib/email/adminAllowlist";
import { natureFollowupNote, type FollowupFaqKind } from "@/lib/faq/groups";
import { SearchModeToggle } from "./SearchModeToggle";
import { accountSearchMode, saveSearchMode, type SearchMode } from "@/lib/chat/searchMode";
import { markModeTried, readBrowserSearchMode, saveBrowserSearchMode } from "@/lib/chat/searchModeTried";
import { BibleWelcome, SermonWelcome } from "./ChatWelcome";
import { closestAnswered, useBibleQuestions } from "@/lib/faq/useBibleQuestions";
import { homeHref, readSiteLanguage, rememberSiteLanguage, isSiteLang } from "@/lib/site/siteLanguage";
import { FEATURES } from "@/lib/site/site";
import { bibleQuestionsHref } from "@/lib/site/home";
const AddToFaqModal = dynamic(
  () => import("@/components/admin/faq/AddToFaqModal").then((m) => ({ default: m.AddToFaqModal })),
  { ssr: false },
);

const MAX_TITLE_LENGTH = 50;
const MOBILE_ACTIVE_TAB_KEY = "branham-mobile-active-tab";
// Mirror the server's per-message and per-window limits in
// src/app/api/chat/route.ts. The cap is enforced upstream — we trim here
// so a long seeded assistant message (e.g. an SEO answer used as
// follow-up context) doesn't trip the proxy's payload validator.
const HISTORY_MAX_MESSAGES = 12;
const HISTORY_MAX_MESSAGE_CHARS = 3900;

function getIsMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 1023px)").matches;
}

function getStoredMobileTab(): "chat" | "sources" {
  if (typeof window === "undefined") return "chat";
  const storedTab = window.sessionStorage.getItem(MOBILE_ACTIVE_TAB_KEY);
  return storedTab === "chat" || storedTab === "sources" ? storedTab : "chat";
}

const ANSWER_VIEW_MODE_KEY = "branham-answer-view-mode";

function getStoredAnswerViewMode(): AnswerViewMode {
  if (typeof window === "undefined") return "full";
  const stored = window.sessionStorage.getItem(ANSWER_VIEW_MODE_KEY);
  return stored === "full" || stored === "quotes" ? stored : "full";
}

function generateTitle(query: string): string {
  const trimmed = query.trim();
  if (trimmed.length <= MAX_TITLE_LENGTH) return trimmed;
  return trimmed.slice(0, MAX_TITLE_LENGTH - 1).trimEnd() + "…";
}

function rowToMessage(row: MessageRow): Message {
  return {
    id: row.id,
    role: row.role as "user" | "assistant",
    content: row.content,
    createdAt: row.created_at,
  };
}

function rowToRagData(row: RagRow): RagData {
  return {
    retrievalQuery: row.retrieval_query,
    ragContext: row.rag_context,
    retrieval: Array.isArray(row.retrieval_metadata)
      ? row.retrieval_metadata
      : [],
  };
}

function rowToConversation(
  row: import("@/lib/db/queries").ConversationRow,
): Conversation {
  return {
    id: row.id,
    title: row.title,
    conversationSummary: row.conversation_summary,
    updatedAt: row.updated_at,
  };
}

interface SendArgs {
  userMessage: Message;
  requestBody: Record<string, unknown>;
  content: string;
  isNew: boolean;
  currentUser: { id: string } | null;
  currentConvId: string;
  kind: FollowupFaqKind | null;
}

interface ChatShellProps {
  initialConversationId?: string;
  triggerWelcomeEmail?: boolean;
  /** `/chat?mode=bible|sermons` (shared links): the mode this first chat starts in. */
  initialSearchMode?: SearchMode;
}

export function ChatShell({
  initialConversationId,
  triggerWelcomeEmail = false,
  initialSearchMode,
}: ChatShellProps) {
  const { user, isLoading: authLoading } = useAuth();
  // Admin-only tools (Add to FAQ). The API routes re-check on the server.
  const isAdmin = isAdminEmail(user?.email);
  const [faqConversationId, setFaqConversationId] = useState<string | null>(null);
  const isAnonymous = !user;
  const [isMobileViewport, setIsMobileViewport] = useState(getIsMobileViewport);

  // ── Conversation state ──────────────────────────────────────────────
  const [conversationId, setConversationId] = useState(
    () => initialConversationId ?? generateId(),
  );
  const [messages, setMessages] = useState<Message[]>([]);
  const [ragData, setRagData] = useState<RagData | null>(null);
  const [streamingStatus, setStreamingStatus] =
    useState<StreamingStatus>("idle");
  const [streamBuffer, setStreamBuffer] = useState("");
  const [conversationSummary, setConversationSummary] = useState<string | null>(
    null,
  );
  // Bible search: set ("bible") when this chat is in Bible search, or
  // started as a follow-up on a Bible or nature FAQ page; every turn is then
  // answered from Scripture (search_mode "bible"). Null = Sermon search.
  // A new chat starts in the mode its link names (?mode=), else Bible search
  // until the reader's last-used mode is known (effect below).
  const [sourceFaqKind, setSourceFaqKind] = useState<FollowupFaqKind | null>(() =>
    !initialConversationId && (initialSearchMode ?? "bible") === "bible" ? "bible" : null,
  );
  // Biblevangel has no sermon search: every chat is Bible search.
  const searchMode: SearchMode = sourceFaqKind || !FEATURES.sermonSearch ? "bible" : "sermons";
  // The reader's last-used mode, used for every new chat.
  const defaultModeRef = useRef<SearchMode>("bible");
  const modeApplied = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // ── Persistence state (logged-in only) ──────────────────────────────
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const [conversationExists, setConversationExists] = useState(false);
  const [conversationLoading, setConversationLoading] = useState(false);

  // ── UI state ────────────────────────────────────────────────────────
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
  const [activeTab, setActiveTab] = useState<"chat" | "sources">(
    getStoredMobileTab,
  );
  const [chatReady, setChatReady] = useState(false);
  const [sourcesReady, setSourcesReady] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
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
  const [answerViewMode, setAnswerViewMode] = useState<AnswerViewMode>(
    getStoredAnswerViewMode,
  );

  // ── Refs ────────────────────────────────────────────────────────────
  const abortRef = useRef<AbortController | null>(null);
  const activeTabRef = useRef<"chat" | "sources">(activeTab);
  const streamRagRef = useRef<RagData | null>(null);
  // Cached args from the last `runChatRequest` call. Used to re-fire the
  // network request when the user taps Retry on the offline modal — without
  // re-adding the optimistic user message to local state.
  const lastSendArgsRef = useRef<SendArgs | null>(null);
  const userLanguageRef = useRef<string | null>(null);
  const [chatLanguage, setChatLanguage] = useState<string>("en");
  // Answered Bible questions in the chat's language: the Bible new-chat
  // screen, the sermon screen's count, and "While you wait".
  const bibleQuestions = useBibleQuestions(chatLanguage);
  const loadIdRef = useRef(0);
  const initialLoadDone = useRef(false);
  const pendingFollowUpRef = useRef<string | null>(null);
  // ── Swipe-to-switch-tab refs ────────────────────────────────────────
  // Direct ref to the 200%-wide slider div — lets us animate via DOM instead
  // of React state, so zero re-renders happen while the finger is moving.
  const mobileSliderRef = useRef<HTMLDivElement>(null);
  // Skip the animated transition on the very first mount (just position it).
  const isInitialSliderMount = useRef(true);
  // Prevent the activeTab useEffect from re-running a CSS transition that was
  // already started imperatively in handleSwipeTouchEnd (would cause a hang).
  const skipNextSliderSync = useRef(false);
  const swipeTouchStart = useRef<{ x: number; y: number } | null>(null);
  const swipeIsHorizontal = useRef<boolean | null>(null);
  const swipeDragX = useRef(0);

  // ── Animated mobile drawer refs ─────────────────────────────────────
  // drawerShouldRender keeps the DOM alive during the close animation
  // so the CSS transition plays before the element is unmounted.
  const [drawerShouldRender, setDrawerShouldRender] = useState(false);
  const drawerCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const drawerBackdropRef = useRef<HTMLDivElement>(null);
  const drawerTouchStartX = useRef<number | null>(null);
  const drawerDragX = useRef(0);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const mediaQuery = window.matchMedia("(max-width: 1023px)");
    const applyViewport = (matches: boolean) => {
      setIsMobileViewport(matches);
      if (!matches) {
        setChatReady(false);
        setSourcesReady(false);
        return;
      }

      const storedTab = getStoredMobileTab();
      activeTabRef.current = storedTab;
      setActiveTab(storedTab);
    };

    applyViewport(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      applyViewport(event.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    activeTabRef.current = activeTab;
    if (typeof window === "undefined" || !isMobileViewport) return;
    window.sessionStorage.setItem(MOBILE_ACTIVE_TAB_KEY, activeTab);
  }, [activeTab, isMobileViewport]);

  // ── Sync mobile slider position imperatively when activeTab changes ──
  // This runs after tab-button taps, sidebar nav, and post-swipe state updates.
  // On the very first mount we skip the transition so the panel starts at the
  // correct position immediately (no animation flash on load).
  // After a swipe commit we skip it entirely — the imperative animation already
  // ran in handleSwipeTouchEnd, and re-setting the transform mid-flight would
  // cause a visible stutter/hang on iOS Safari.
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

  // Open: mount → next paint → CSS transition slides in.
  const openMobileDrawer = useCallback(() => {
    if (drawerCloseTimerRef.current) {
      clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    setDrawerShouldRender(true);
    // Two rAFs ensure the element is painted at translateX(-100%) before
    // we flip mobileDrawerOpen → true (which triggers the CSS transition).
    requestAnimationFrame(() =>
      requestAnimationFrame(() => setMobileDrawerOpen(true)),
    );
  }, []);

  // Close: CSS transition plays while still mounted, then unmount.
  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
    drawerCloseTimerRef.current = setTimeout(() => {
      setDrawerShouldRender(false);
      drawerCloseTimerRef.current = null;
    }, 260);
  }, []);

  const handleTabChange = useCallback((tab: "chat" | "sources") => {
    activeTabRef.current = tab;
    setActiveTab(tab);
    if (tab === "chat") {
      setChatReady(false);
      return;
    }
    setSourcesReady(false);
  }, []);

  const handleAnswerViewModeChange = useCallback((mode: AnswerViewMode) => {
    setAnswerViewMode(mode);
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem(ANSWER_VIEW_MODE_KEY, mode);
    }
  }, []);

  // ── Animated swipe-to-switch-tab — fully imperative, zero re-renders ──
  // We drive the slider DOM node directly during the gesture so React's
  // reconciler is never involved until the swipe commits (tab change).

  const handleSwipeTouchStart = useCallback((e: React.TouchEvent) => {
    const t = e.touches[0];
    swipeTouchStart.current = { x: t.clientX, y: t.clientY };
    swipeIsHorizontal.current = null;
    swipeDragX.current = 0;
    // Disable CSS transition while the finger is down — must be instant.
    const el = mobileSliderRef.current;
    if (el) el.style.transition = "none";
  }, []);

  const handleSwipeTouchMove = useCallback((e: React.TouchEvent) => {
    const el = mobileSliderRef.current;
    if (!swipeTouchStart.current || !el) return;
    const t = e.touches[0];
    const dx = t.clientX - swipeTouchStart.current.x;
    const dy = t.clientY - swipeTouchStart.current.y;

    // Lock gesture direction on first significant movement.
    if (swipeIsHorizontal.current === null) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        swipeIsHorizontal.current = Math.abs(dx) > Math.abs(dy);
      }
      return;
    }
    if (!swipeIsHorizontal.current) return; // vertical — ignore

    // Clamp: Chat only swipes left (→ Sources), Sources only swipes right (→ Chat).
    const clamped =
      activeTabRef.current === "chat" ? Math.min(0, dx) : Math.max(0, dx);
    swipeDragX.current = clamped;

    // Direct DOM write — the only thing that moves the slider during drag.
    const base = activeTabRef.current === "sources" ? "-50%" : "0%";
    el.style.transform = `translateX(calc(${base} + ${clamped}px))`;
  }, []);

  // Also fires on touchcancel so a cancelled gesture snaps back cleanly.
  const handleSwipeTouchEnd = useCallback(() => {
    const el = mobileSliderRef.current;
    const startX = swipeTouchStart.current?.x ?? Infinity;
    swipeTouchStart.current = null;
    const dx = swipeDragX.current;
    swipeDragX.current = 0;
    const wasHorizontal = swipeIsHorizontal.current === true;
    swipeIsHorizontal.current = null;

    if (!el) return;

    // Re-enable transition for the snap/commit animation.
    const transition = "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)";
    el.style.transition = transition;

    // Right-swipe from the left edge of the chat panel opens the drawer.
    if (wasHorizontal && dx > 60 && startX < 44 && activeTabRef.current === "chat") {
      el.style.transform = "translateX(0%)";
      openMobileDrawer();
      return;
    }

    if (!wasHorizontal || Math.abs(dx) <= 60) {
      // Not a swipe, or too short — snap back to current tab.
      el.style.transform =
        activeTabRef.current === "sources" ? "translateX(-50%)" : "translateX(0%)";
      return;
    }

    if (dx < 0 && activeTabRef.current === "chat") {
      // Committed swipe left → Sources.
      el.style.transform = "translateX(-50%)";
      skipNextSliderSync.current = true;
      handleTabChange("sources");
    } else if (dx > 0 && activeTabRef.current === "sources") {
      // Committed swipe right → Chat.
      el.style.transform = "translateX(0%)";
      skipNextSliderSync.current = true;
      handleTabChange("chat");
    } else {
      el.style.transform =
        activeTabRef.current === "sources" ? "translateX(-50%)" : "translateX(0%)";
    }
  }, [handleTabChange]);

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
    const clamped = Math.min(0, dx); // only leftward drag (closing)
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
      // Committed close — animate out, then let closeMobileDrawer schedule unmount.
      el.style.transform = "translateX(-100%)";
      if (bd) { bd.style.transition = "opacity 0.25s"; bd.style.opacity = "0"; }
      closeMobileDrawer();
    } else {
      // Snap back open.
      el.style.transform = "translateX(0)";
      if (bd) { bd.style.transition = "opacity 0.25s"; bd.style.opacity = "0.4"; }
    }
  }, [closeMobileDrawer]);

  // ── Load conversations list (sidebar) ───────────────────────────────
  const loadConversations = useCallback(async () => {
    if (!user) return;
    setConversationsLoading(true);
    try {
      const rows = await fetchConversations(user.id);
      setConversations(rows.map(rowToConversation));
    } catch (err) {
      console.error("Failed to load conversations:", err);
    } finally {
      setConversationsLoading(false);
    }
  }, [user]);

  // ── Load a specific conversation ────────────────────────────────────
  const loadConversation = useCallback(
    async (id: string) => {
      if (!user) return;
      const thisLoadId = ++loadIdRef.current;
      setConversationLoading(true);
      setError(null);

      try {
        const [conv, msgs, rag] = await Promise.all([
          fetchConversation(id),
          fetchMessages(id),
          fetchLatestRag(id),
        ]);

        if (loadIdRef.current !== thisLoadId) return;

        // Biblevangel opens only Bible and nature chats, never a sermon-search chat.
        if (!conv || (!FEATURES.sermonSearch && !conv.source_faq_kind)) {
          setError("Conversation not found.");
          setConversationLoading(false);
          return;
        }

        setConversationId(id);
        setMessages(msgs.map(rowToMessage));
        setRagData(rag ? rowToRagData(rag) : null);
        setConversationSummary(conv.conversation_summary);
        setSourceFaqKind(conv.source_faq_kind ?? null);
        setConversationExists(true);
        setStreamBuffer("");
        setStreamingStatus("idle");
        setChatReady(false);
        setSourcesReady(false);
        const nextTab = isMobileViewport
          ? activeTabRef.current
          : rag
            ? "sources"
            : "chat";
        setActiveTab(nextTab);
      } catch (err) {
        if (loadIdRef.current !== thisLoadId) return;
        console.error("Failed to load conversation:", err);
        setError("Failed to load conversation. Please try again.");
      } finally {
        if (loadIdRef.current === thisLoadId) {
          setConversationLoading(false);
        }
      }
    },
    [isMobileViewport, user],
  );

  // ── Initial data load (runs once after auth resolves) ───────────────
  useEffect(() => {
    if (authLoading || !user || initialLoadDone.current) return;
    initialLoadDone.current = true;

    loadConversations();
    fetchUserLanguage(user.id)
      .then((lang) => {
        // Don't overwrite if seo_followup/pending_share_followup already set a language for this conversation.
        if (!userLanguageRef.current) {
          userLanguageRef.current = lang;
          if (lang) setChatLanguage(lang);
        }
      })
      .catch(console.error);

    const pendingShareFollowupRaw = localStorage.getItem("pending_share_followup");
    const pendingSlug = localStorage.getItem("pending_seo_slug");
    const pendingSlugLanguage = localStorage.getItem("pending_seo_language");

    if (pendingShareFollowupRaw && !initialConversationId) {
      localStorage.removeItem("pending_share_followup");
      (async () => {
        try {
          const parsed = JSON.parse(pendingShareFollowupRaw) as {
            shareHash: string;
            query: string | null;
            language?: string;
          };
          const newConvId = await forkConversationFromShare(parsed.shareHash, user.id);
          if (newConvId) {
            if (parsed.query) {
              pendingFollowUpRef.current = parsed.query;
            }
            // Always use the share's language for this conversation —
            // the user explicitly opened a link in that language.
            if (parsed.language && ["en", "es", "fr"].includes(parsed.language)) {
              userLanguageRef.current = parsed.language;
              setChatLanguage(parsed.language);
            }
            window.history.replaceState(null, "", `/chat/${newConvId}`);
            await loadConversation(newConvId);
          }
        } catch (err) {
          console.error("Failed to fork shared conversation:", err);
        }
      })();
    } else if (pendingSlug && !initialConversationId) {
      localStorage.removeItem("pending_seo_slug");
      localStorage.removeItem("pending_seo_language");
      (async () => {
        try {
          const pageLanguage = pendingSlugLanguage && ["en", "es", "fr"].includes(pendingSlugLanguage) ? pendingSlugLanguage : "en";
          const seoData = await fetchSeoPageClient(pendingSlug, pageLanguage);
          if (!seoData) return;
          // The reader followed up on a page in this language.
          userLanguageRef.current = pageLanguage;
          setChatLanguage(pageLanguage);

          const convId = generateId();
          const userMsgId = generateId();
          const assistantMsgId = generateId();

          await createConversation(convId, user.id, seoData.question, seoData.followup_kind);
          await saveMessage(userMsgId, convId, user.id, "user", seoData.question);
          await saveMessage(assistantMsgId, convId, user.id, "assistant", seoData.answer_markdown);
          const processedSeoRag = postprocessRag(seoData.rag_context);

          await Promise.all([
            upsertRag(convId, processedSeoRag, seoData.question),
            updateConversationAfterTurn(convId, seoData.conversation_summary),
          ]);

          setConversationId(convId);
          setConversationExists(true);
          setMessages([
            { id: userMsgId, role: "user", content: seoData.question, createdAt: new Date().toISOString() },
            { id: assistantMsgId, role: "assistant", content: seoData.answer_markdown, createdAt: new Date().toISOString() },
          ]);
          setRagData({
            retrievalQuery: seoData.question,
            ragContext: processedSeoRag,
            retrieval: [],
          });
          setConversationSummary(seoData.conversation_summary);
          setSourceFaqKind(seoData.followup_kind);
          setChatReady(false);
          setSourcesReady(false);
          window.history.replaceState(null, "", `/chat/${convId}`);
          loadConversations();
        } catch (err) {
          console.error("Failed to seed conversation from SEO:", err);
        }
      })();
    } else if (initialConversationId) {
      const raw = localStorage.getItem("seo_followup");
      if (raw) {
        localStorage.removeItem("seo_followup");
        try {
          const parsed = JSON.parse(raw);
          if (parsed.conversationId === initialConversationId && parsed.query) {
            pendingFollowUpRef.current = parsed.query;
            // Always use the SEO page's language for this conversation —
            // the user explicitly opened an ES/FR page and followed up there.
            if (parsed.language && ["en", "es", "fr"].includes(parsed.language)) {
              userLanguageRef.current = parsed.language;
              setChatLanguage(parsed.language);
            }
          }
        } catch { /* malformed JSON — ignore */ }
      }
      loadConversation(initialConversationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user]);

  // ── Auto-send pending SEO follow-up after conversation loads ─────────
  useEffect(() => {
    if (conversationLoading || !conversationExists || !pendingFollowUpRef.current) return;
    const query = pendingFollowUpRef.current;
    pendingFollowUpRef.current = null;
    handleSendMessage(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationLoading, conversationExists]);

  // ── Select conversation from sidebar ────────────────────────────────
  const handleSelectConversation = useCallback(
    async (id: string) => {
      if (id === conversationId && conversationExists) return;
      abortRef.current?.abort();
      streamRagRef.current = null;
      window.history.replaceState(null, "", `/chat/${id}`);
      await loadConversation(id);
    },
    [conversationId, conversationExists, loadConversation],
  );

  // ── Run a chat request (fetch + SSE + persistence) ──────────────────
  // Pulled out of `handleSendMessage` so the offline-modal Retry button can
  // re-fire the network call without re-adding an optimistic user message.
  // All DB writes are deferred until the `final` event arrives — if the
  // stream never reaches `final`, nothing is persisted (no ghost rows).
  const runChatRequest = useCallback(
    async (args: SendArgs) => {
      const { userMessage, requestBody, content, isNew, currentUser, currentConvId, kind } = args;
      lastSendArgsRef.current = args;

      setStreamingStatus("connecting");
      setStreamBuffer("");
      setRagData(null);
      setError(null);
      setChatReady(false);
      setSourcesReady(false);
      streamRagRef.current = null;

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      let buffer = "";
      let firstDelta = true;
      let receivedDone = false;
      let receivedTerminal = false; // saw `final` (any mode) or explicit `error` event

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });

        if (!response.ok) {
          const errBody = await response.json().catch(() => ({}));
          throw new Error(
            (errBody as Record<string, string>).error ||
              `Request failed (${response.status})`,
          );
        }

        if (!response.body) {
          throw new Error("No response stream received");
        }

        const reader = response.body.getReader();

        await processSSEStream(
          reader,
          (event) => {
            switch (event.type) {
              case "start":
                break;

              case "rag": {
                const rag: RagData = {
                  retrievalQuery: event.retrievalQuery,
                  ragContext: event.ragContext,
                  retrieval: event.retrieval as unknown[],
                };
                streamRagRef.current = rag;
                setRagData(rag);
                setStreamingStatus("rag_received");
                // Bible search has no passages panel: nothing to point at.
                if (kind) break;
                if (isMobileViewport) {
                  if (activeTabRef.current !== "sources") {
                    setSourcesReady(true);
                  }
                } else {
                  setActiveTab("sources");
                }
                break;
              }

              case "delta": {
                buffer += event.text;
                setStreamBuffer(stripAnswerPrefix(buffer));
                if (firstDelta) {
                  firstDelta = false;
                  setStreamingStatus("streaming");
                  if (isMobileViewport) {
                    // Only show "Chat ready" badge if user is NOT already on chat.
                    // Do NOT clear sourcesReady here — both notifications can coexist.
                    if (activeTabRef.current !== "chat") {
                      setChatReady(true);
                    }
                  } else {
                    setActiveTab("chat");
                  }
                }
                break;
              }

              case "final": {
                receivedTerminal = true;
                const finalAnswer = stripParagraphLetterSuffixes(
                  stripAnswerPrefix(event.answer),
                );

                if (event.mode === "error") {
                  setError(finalAnswer || "An error occurred");
                  setStreamBuffer("");
                  setStreamingStatus("error");
                  break;
                }

                const assistantMessage: Message = {
                  id: generateId(),
                  role: "assistant",
                  content: finalAnswer,
                  createdAt: new Date().toISOString(),
                  language: event.language,
                };
                setMessages((prev) => [...prev, assistantMessage]);
                setStreamBuffer("");
                setStreamingStatus("complete");

                if (event.conversationSummary) {
                  setConversationSummary(event.conversationSummary);
                }

                // ── Persist the whole turn atomically (logged-in only) ───
                // We deliberately defer ALL writes (conversation row, user
                // message, assistant message, rag, summary) until the
                // assistant has actually replied — so a request that errors
                // out mid-stream leaves no ghost rows in the DB.
                if (currentUser) {
                  const currentRag = streamRagRef.current;
                  const summary = event.conversationSummary;
                  const apiTitle = event.querySummary;
                  const shouldUpdateTitle = isNew && !!apiTitle;

                  (async () => {
                    try {
                      if (isNew) {
                        await createConversation(
                          currentConvId,
                          currentUser.id,
                          generateTitle(content),
                          kind,
                        );
                        setConversationExists(true);
                        window.history.replaceState(
                          null,
                          "",
                          `/chat/${currentConvId}`,
                        );
                      }
                      // User message must land before the assistant message
                      // for chronological consistency in the messages query.
                      await saveMessage(
                        userMessage.id,
                        currentConvId,
                        currentUser.id,
                        "user",
                        content,
                      );
                      await Promise.all([
                        saveMessage(
                          assistantMessage.id,
                          currentConvId,
                          currentUser.id,
                          "assistant",
                          finalAnswer,
                        ),
                        currentRag
                          ? upsertRag(
                              currentConvId,
                              postprocessRag(currentRag.ragContext),
                              currentRag.retrievalQuery,
                              currentRag.retrieval,
                            )
                          : Promise.resolve(),
                        updateConversationAfterTurn(
                          currentConvId,
                          summary ?? null,
                        ),
                        shouldUpdateTitle
                          ? renameConversation(currentConvId, apiTitle)
                          : Promise.resolve(),
                      ]);
                      loadConversations();
                    } catch (err) {
                      console.error(
                        "Failed to persist conversation turn:",
                        err,
                      );
                    }
                  })();
                }
                break;
              }

              case "done":
                receivedDone = true;
                setStreamingStatus("idle");
                break;

              case "error":
                receivedTerminal = true;
                setError(event.answer || "An error occurred");
                setStreamBuffer("");
                setStreamingStatus("error");
                break;
            }
          },
          controller.signal,
        );

        if (!controller.signal.aborted && !receivedDone) {
          if (receivedTerminal) {
            // Got `final` or `error` but the upstream forgot to send `done`.
            // Settle `complete` → `idle`; leave any explicit `error` alone.
            setStreamingStatus((prev) => (prev === "complete" ? "idle" : prev));
          } else {
            // Stream EOF'd in a non-terminal state (connecting / rag_received /
            // streaming) — the upstream API was interrupted mid-request (Cloud
            // Run instance unavailable, network blip, provider failure). Surface
            // a friendly error so the user isn't stuck on "Finalizing response…".
            setError(
              "The connection was interrupted before we could finish your response. Please try again.",
            );
            setStreamBuffer("");
            setStreamingStatus("error");
          }
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (isOfflineError(err)) {
          // Park the args so Retry can re-fire without re-adding the
          // optimistic user message. The user message stays visible in
          // local state; nothing has been persisted yet.
          setStreamBuffer("");
          setStreamingStatus("idle");
          setOfflineModalOpen(true);
          return;
        }
        const msg =
          err instanceof Error ? err.message : "Something went wrong";
        setError(msg);
        setStreamBuffer("");
        setStreamingStatus("error");
      }
    },
    [isMobileViewport, loadConversations],
  );

  // ── Send message ────────────────────────────────────────────────────
  const handleSendMessage = useCallback(
    async (content: string) => {
      const hasExistingUserMessage = messages.some((m) => m.role === "user");
      if (isAnonymous && hasExistingUserMessage) {
        setShowLoginModal(true);
        return;
      }

      // Keep the last N turns and truncate any oversized message so the
      // proxy's per-message validator doesn't 400 us. The full assistant
      // answer always lives in `messages` for rendering; the history we
      // send is just enough recent context for the LLM to follow up.
      const recentMessages = messages.slice(-HISTORY_MAX_MESSAGES);
      const historyWindow =
        recentMessages.length > 0
          ? recentMessages.map((m) => ({
              role: m.role,
              content:
                m.content.length > HISTORY_MAX_MESSAGE_CHARS
                  ? m.content.slice(0, HISTORY_MAX_MESSAGE_CHARS) + "…"
                  : m.content,
            }))
          : undefined;

      const requestBody: Record<string, unknown> = {
        conversation_id: conversationId,
        query: content,
      };
      const lang = userLanguageRef.current;
      if (lang && ["en", "es", "fr"].includes(lang)) {
        requestBody.user_language = lang;
      }
      if (conversationSummary) {
        requestBody.conversation_summary =
          conversationSummary.length > HISTORY_MAX_MESSAGE_CHARS
            ? conversationSummary.slice(0, HISTORY_MAX_MESSAGE_CHARS) + "…"
            : conversationSummary;
      }
      if (historyWindow) {
        requestBody.history_window = historyWindow;
      }
      if (sourceFaqKind || !FEATURES.sermonSearch) {
        requestBody.search_mode = "bible";
      }
      markModeTried(searchMode);
      // The mode of a new chat's first question becomes the default for the next new chat.
      // Biblevangel leaves the default alone: it's BranhamSermons.ai's setting.
      if (FEATURES.sermonSearch && messages.length === 0 && sourceFaqKind !== "nature") {
        defaultModeRef.current = searchMode;
        saveBrowserSearchMode(searchMode);
        if (user && user.user_metadata?.search_mode !== searchMode) {
          saveSearchMode(searchMode).catch((err) => console.error("Failed to save search mode:", err));
        }
      }

      const userMessage: Message = {
        id: generateId(),
        role: "user",
        content,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, userMessage]);

      await runChatRequest({
        userMessage,
        requestBody,
        content,
        isNew: !conversationExists,
        currentUser: user,
        currentConvId: conversationId,
        kind: sourceFaqKind,
      });
    },
    [
      isAnonymous,
      user,
      messages,
      conversationId,
      conversationSummary,
      conversationExists,
      sourceFaqKind,
      searchMode,
      runChatRequest,
    ],
  );

  // ── Offline-modal handlers ──────────────────────────────────────────
  const handleOfflineRetry = useCallback(() => {
    const args = lastSendArgsRef.current;
    setOfflineModalOpen(false);
    if (!args) return;
    void runChatRequest(args);
  }, [runChatRequest]);

  const handleOfflineDismiss = useCallback(() => {
    setOfflineModalOpen(false);
  }, []);

  // ── New conversation ────────────────────────────────────────────────
  const handleNewConversation = useCallback(() => {
    abortRef.current?.abort();
    setConversationId(generateId());
    setMessages([]);
    setRagData(null);
    setStreamingStatus("idle");
    setStreamBuffer("");
    setConversationSummary(null);
    setSourceFaqKind(defaultModeRef.current === "bible" ? "bible" : null);
    setError(null);
    setActiveTab("chat");
    setChatReady(false);
    setSourcesReady(false);
    setConversationExists(false);
    setConversationLoading(false);
    streamRagRef.current = null;
    lastSendArgsRef.current = null;
    setOfflineModalOpen(false);
    window.history.replaceState(null, "", "/chat");
  }, []);

  // ── Rename conversation ──────────────────────────────────────────────
  const handleRenameConversation = useCallback(
    async (id: string, newTitle: string) => {
      try {
        await renameConversation(id, newTitle);
        setConversations((prev) =>
          prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c)),
        );
      } catch (err) {
        console.error("Failed to rename conversation:", err);
      }
    },
    [],
  );

  // ── Delete conversation ─────────────────────────────────────────────
  const handleDeleteConversation = useCallback(
    async (id: string) => {
      try {
        await deleteConversation(id);
        setConversations((prev) => prev.filter((c) => c.id !== id));

        if (id === conversationId) {
          handleNewConversation();
        }
      } catch (err) {
        console.error("Failed to delete conversation:", err);
      }
    },
    [conversationId, handleNewConversation],
  );

  // ── Share conversation ──────────────────────────────────────────────
  const handleShareConversation = useCallback(
    (id: string) => {
      if (!user) return;
      // Open the modal immediately with a client-generated hash/URL — the
      // hash needs no DB round-trip to compute, so there's no reason to
      // make the user wait on fetchMessages/fetchLatestRag/fetchConversation
      // (+ the createShare insert) before seeing anything. Those run in the
      // background below; shareModalCard stays null (Download disabled,
      // "Preparing…" shown) until they finish.
      const shareHash = generateShareHash();
      const path =
        chatLanguage === "en" ? `/share/${shareHash}` : `/${chatLanguage}/share/${shareHash}`;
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
            language: chatLanguage,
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
        } catch (err) {
          console.error("Failed to create share:", err);
          setShareModalError(true);
        }
      })();
    },
    [user, chatLanguage],
  );

  // ── Sermon search / Bible search ────────────────────────────────────
  // The switch shows only on a new chat; a chat keeps its mode for every follow-up.
  const handleSearchModeChange = useCallback((mode: SearchMode) => {
    setSourceFaqKind(mode === "bible" ? "bible" : null);
  }, []);

  // New chats open in the reader's last-used mode (account, else this
  // browser), else Bible search. A mode link (?mode=) decides this first chat.
  useEffect(() => {
    if (authLoading || modeApplied.current) return;
    modeApplied.current = true;
    const last: SearchMode = FEATURES.sermonSearch ? (accountSearchMode(user ?? null) ?? readBrowserSearchMode() ?? "bible") : "bible";
    defaultModeRef.current = last;
    if (!initialConversationId && !initialSearchMode) setSourceFaqKind(last === "bible" ? "bible" : null);
  }, [authLoading, user, initialConversationId, initialSearchMode]);

  // Not signed in: answers come in the site language (the switcher's pick,
  // else the browser's language). Signed-in readers keep their profile's.
  useEffect(() => {
    if (authLoading || user || userLanguageRef.current) return;
    const lang = readSiteLanguage();
    userLanguageRef.current = lang;
    setChatLanguage(lang);
  }, [authLoading, user]);

  // Bible search has no passages panel: keep phones on the answer.
  useEffect(() => {
    if (searchMode === "bible") {
      setActiveTab("chat");
      setSourcesReady(false);
    }
  }, [searchMode]);

  // ── Chat language change ────────────────────────────────────────────
  const handleChatLanguageChange = useCallback(
    async (lang: string) => {
      userLanguageRef.current = lang;
      setChatLanguage(lang);
      if (!user && isSiteLang(lang)) rememberSiteLanguage(lang);
      if (user) {
        try {
          await updateUserLanguage(user.id, lang);
        } catch (err) {
          console.error("Failed to update language:", err);
        }
      }
    },
    [user],
  );

  // ── Auth loading skeleton ───────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="app-screen flex h-dvh items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-sm text-zinc-400">
          <svg
            className="h-5 w-5 animate-spin"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
          Loading…
        </div>
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────
  const strings = getChatStrings(chatLanguage);
  const isBible = searchMode === "bible";
  const isNewChat = messages.length === 0 && !conversationExists && !conversationLoading;
  const stages: [string, string, string] | undefined = isBible ? [strings.stageSearching, strings.stageStructuring, strings.stageFinalizing] : undefined;
  const lastUserQuestion = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const waiting = streamingStatus === "connecting" || streamingStatus === "rag_received";
  const related = isBible && waiting && bibleQuestions ? closestAnswered(bibleQuestions.all, lastUserQuestion) : null;
  const waitTip = related ? (
    <>
      {strings.whileYouWait}{" "}
      <Link prefetch={false} href={chatLanguage === "en" ? `/q/${related.slug}` : `/${chatLanguage}/q/${related.slug}`} target="_blank" className="font-medium text-[var(--home-meadow)] hover:underline dark:text-[var(--home-leaf)]">
        {related.question}
      </Link>{" "}
      {strings.isAlreadyAnswered}
    </>
  ) : undefined;
  const welcome = isBible ? (
    <BibleWelcome strings={strings} lang={chatLanguage} questions={bibleQuestions} />
  ) : (
    <SermonWelcome strings={strings} lang={chatLanguage} bibleCount={bibleQuestions?.all.length ?? null} onAsk={(q) => void handleSendMessage(q)} />
  );
  // Biblevangel's questions page is the Bible questions (no doctrinal FAQ).
  const faqHref = FEATURES.doctrinalFaq ? (chatLanguage === "en" ? "/faq" : `/${chatLanguage}/faq`) : bibleQuestionsHref(chatLanguage);
  const aboutPageHref = aboutHref(chatLanguage);
  const altarPageHref = altarHref(chatLanguage);

  return (
    <div className="app-screen flex h-dvh bg-background">
      <WelcomeEmailTrigger enabled={triggerWelcomeEmail && FEATURES.welcomeEmail} />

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
            onNewChat={handleNewConversation}
            aboutHref={aboutPageHref}
            altarHref={altarPageHref}
            aboutLabel={strings.aboutLink}
            altarLabel={strings.altarLink}
          />
        ) : (
          <ConversationSidebar
            user={user ?? null}
            conversations={conversations}
            activeConversationId={conversationId}
            isLoading={conversationsLoading}
            onNewChat={handleNewConversation}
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
      {/* Conditionally mounted; drawerShouldRender stays true during the
          close animation so the CSS transition finishes before unmounting. */}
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
              activeConversationId={conversationId}
              isLoading={conversationsLoading}
              onNewChat={handleNewConversation}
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
        <MobileHeader
          activeTab={activeTab}
          onTabChange={handleTabChange}
          onMenuOpen={openMobileDrawer}
          onNewChat={handleNewConversation}
          onShare={() => conversationId && handleShareConversation(conversationId)}
          hasMessages={messages.length > 0}
          hasRag={!!ragData}
          chatReady={chatReady}
          sourcesReady={sourcesReady}
          strings={strings}
          faqHref={faqHref}
          altarHref={altarPageHref}
          showTabs={!isBible}
        />

        {/* ── Sensitive-inquiry disclaimer (all users, always visible) ── */}
        <SensitiveUseBanner language={chatLanguage} />

        {/* ── Anonymous banner (desktop only) ── */}
        {isAnonymous && (
          <div className="hidden lg:block">
            <AnonymousBanner strings={strings} faqHref={faqHref} next={`/chat?mode=${searchMode}`} />
          </div>
        )}

        {/* ── Desktop share bar ── */}
        <div className="hidden items-center justify-between border-b border-zinc-200 bg-[var(--surface-base)] px-4 py-2 lg:flex dark:border-zinc-800">
          <Link
            prefetch={false}
            href={homeHref(chatLanguage)}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M19 12H5m6-6-6 6 6 6" />
            </svg>
            {strings.homeLink}
          </Link>
          {!isBible && (
            <AnswerViewToggle
              mode={answerViewMode}
              onChange={handleAnswerViewModeChange}
              fullLabel={strings.answerViewFullLabel}
              quotesLabel={strings.answerViewQuotesLabel}
            />
          )}
          <button
            type="button"
            onClick={() => conversationId && handleShareConversation(conversationId)}
            disabled={messages.length === 0}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <svg className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.769-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z"
              />
            </svg>
            {strings.shareAction}
          </button>
        </div>

        {/* ── Desktop: the answer, with the passages in a column on the
            right in sermon search (Bible search has no passages panel). ── */}
        <div className="hidden min-h-0 flex-1 overflow-hidden lg:flex">
          <div className="min-w-0 flex-1 overflow-hidden">
            <ChatPanel
              messages={messages}
              streamingStatus={streamingStatus}
              streamBuffer={streamBuffer}
              error={error}
              isLoading={conversationLoading}
              welcomeDescription={isBible ? strings.welcomeDescriptionBible : strings.welcomeDescription}
              finalizingText={strings.finalizingResponse}
              mode={isBible ? "full" : answerViewMode}
              onModeChange={handleAnswerViewModeChange}
              answerViewFullLabel={strings.answerViewFullLabel}
              answerViewQuotesLabel={strings.answerViewQuotesLabel}
              answerViewQuotesEmpty={strings.answerViewQuotesEmpty}
              welcome={welcome}
              stages={stages}
              waitTip={waitTip}
              showAnswerView={!isBible}
            />
          </div>
          {!isBible && (
            <aside className="w-[36%] max-w-[34rem] min-w-[19rem] shrink-0 overflow-hidden border-l border-zinc-200 dark:border-zinc-800">
              <SourcesPanel
                ragData={ragData}
                streamingStatus={streamingStatus}
                passagesTitle={strings.passagesTitle}
                passagesDescription={strings.passagesEmpty}
                passagesSectionHeader={strings.passagesSectionHeader}
                language={chatLanguage}
              />
            </aside>
          )}
        </div>

        {/* ── Mobile: sliding tab panels ── */}
        {/* Both panels sit side-by-side in a 200%-wide inner div.           translateX(0%)  → Chat visible                                    translateX(-50%) → Sources visible (−50% of 200% = −100vw)       During a drag, dragX shifts the position live so panels glide.    touch-action:pan-y lets the browser handle vertical scroll inside     each panel without interfering with our horizontal swipe detection. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:hidden">
          {isAnonymous && <AnonymousBanner strings={strings} faqHref={faqHref} next={`/chat?mode=${searchMode}`} />}

          <div className="relative flex-1 overflow-hidden">
            {/* transform/transition are managed imperatively via mobileSliderRef */}
            <div
              ref={mobileSliderRef}
              style={{
                display: "flex",
                width: "200%",
                height: "100%",
                willChange: "transform",
                touchAction: "pan-y",
              }}
              // Bible search has no passages tab to swipe to.
              onTouchStart={isBible ? undefined : handleSwipeTouchStart}
              onTouchMove={isBible ? undefined : handleSwipeTouchMove}
              onTouchEnd={isBible ? undefined : handleSwipeTouchEnd}
              onTouchCancel={isBible ? undefined : handleSwipeTouchEnd}
            >
              {/* Chat — 50% of 200% inner = 100% of viewport */}
              <div style={{ width: "50%", height: "100%", overflow: "hidden" }}>
                <ChatPanel
                  messages={messages}
                  streamingStatus={streamingStatus}
                  streamBuffer={streamBuffer}
                  error={error}
                  isLoading={conversationLoading}
                  welcomeDescription={isBible ? strings.welcomeDescriptionBible : strings.welcomeDescription}
                  finalizingText={strings.finalizingResponse}
                  mode={isBible ? "full" : answerViewMode}
                  onModeChange={handleAnswerViewModeChange}
                  answerViewFullLabel={strings.answerViewFullLabel}
                  answerViewQuotesLabel={strings.answerViewQuotesLabel}
                  answerViewQuotesEmpty={strings.answerViewQuotesEmpty}
                  welcome={welcome}
                  stages={stages}
                  waitTip={waitTip}
                  showAnswerView={!isBible}
                />
              </div>
              {/* Sources — 50% of 200% inner = 100% of viewport */}
              <div style={{ width: "50%", height: "100%", overflow: "hidden" }}>
                {/* Bible search has no passages: don't build the hidden panel */}
                {!isBible && (
                  <SourcesPanel
                    ragData={ragData}
                    streamingStatus={streamingStatus}
                    passagesTitle={strings.passagesTitle}
                    passagesDescription={strings.passagesEmpty}
                    passagesSectionHeader={strings.passagesSectionHeader}
                    language={chatLanguage}
                  />
                )}
              </div>
            </div>

            {/* Swipe-direction affordance — outline-only chevron pinned to
                whichever edge points toward the ready-but-unread tab.
                Conditionally rendered so the active animation runs fresh
                each time the affordance becomes applicable. */}
            {!isBible && activeTab === "chat" && sourcesReady && (
              <SwipeAffordance
                direction="right"
                label={strings.viewPassages}
                onTap={() => handleTabChange("sources")}
              />
            )}
            {activeTab === "sources" && chatReady && (
              <SwipeAffordance
                direction="left"
                label={strings.backToAnswer}
                onTap={() => handleTabChange("chat")}
              />
            )}
          </div>
        </div>

        {/* New-topic nudge — visible only once there are messages (sermon search: it's about passages) */}
        {messages.length > 0 && !isBible && (
          <div className="bg-[var(--surface-base)] px-4 pb-1.5 pt-1 text-center">
            <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
              {strings.switchingTopics}{" "}
              <button
                type="button"
                onClick={handleNewConversation}
                className="underline transition-colors hover:text-zinc-600 dark:hover:text-zinc-300"
              >
                {strings.startNewChat}
              </button>{" "}
              {strings.forMorePassages}
            </p>
          </div>
        )}

        {/* ── Chat language indicator (all users) ── */}
        <div className="bg-[var(--surface-base)] px-4 pb-1 pt-1.5">
          {isNewChat && isBible && (
            <div className="mx-auto mb-2 hidden max-w-3xl items-center gap-3 text-[13px] lg:flex text-zinc-500 before:flex-1 before:border-t before:border-zinc-200 after:flex-1 after:border-t after:border-zinc-200 dark:text-zinc-400 dark:before:border-zinc-700 dark:after:border-zinc-700">
              {strings.orAskOwn}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
            {/* Only on a new chat: a chat keeps its mode for every follow-up. */}
            {isNewChat && FEATURES.sermonSearch && <SearchModeToggle
              mode={searchMode}
              onChange={handleSearchModeChange}
              sermonsLabel={strings.searchModeSermons}
              bibleLabel={strings.searchModeBible}
              groupLabel={strings.searchModeLabel}
              disabled={streamingStatus === "connecting" || streamingStatus === "rag_received" || streamingStatus === "streaming"}
            />}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                {strings.respondingIn}
              </span>
              <ChatLanguagePill
                language={chatLanguage}
                onChange={handleChatLanguageChange}
              />
            </div>
          </div>
          {strings.sermonCountNote && !isBible ? (
            <p className="mt-0.5 text-center text-[10px] text-zinc-400 dark:text-zinc-500">
              {strings.sermonCountNote}
            </p>
          ) : null}
        </div>

        {/* ── Composer (always visible) ── */}
        <Composer
          onSend={handleSendMessage}
          disabled={false}
          streamingStatus={streamingStatus}
          placeholder={searchMode === "bible" ? strings.askPlaceholderBible : strings.askPlaceholder}
          waitingPlaceholder={strings.waitingPlaceholder}
          note={sourceFaqKind === "nature" ? natureFollowupNote(chatLanguage) : isNewChat && isBible ? strings.bibleWaitNote : undefined}
        />
      </div>

      {/* ── Login modal ── */}
      {showLoginModal && (
        <LoginModal
          onClose={() => setShowLoginModal(false)}
          // Back to the same search (Bible or sermons) after sign-up and the profile step.
          next={`/chat?mode=${searchMode}`}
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

// ── Chat language pill ───────────────────────────────────────────────

const CHAT_LANG_OPTIONS = [
  { code: "en", label: "English", flag: "🇺🇸" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "es", label: "Español", flag: "🇪🇸" },
] as const;

function ChatLanguagePill({
  language,
  onChange,
}: {
  language: string;
  onChange: (lang: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const current =
    CHAT_LANG_OPTIONS.find((o) => o.code === language) ?? CHAT_LANG_OPTIONS[0];
  const isNonDefault = language !== "en";

  useEffect(() => {
    if (!open) return;
    function onOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
          isNonDefault
            ? "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100 dark:border-amber-800/50 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/30"
            : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
        }`}
      >
        <span>{current.flag}</span>
        <span>{current.label}</span>
        <svg
          className="h-2.5 w-2.5 opacity-50"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2.5}
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M19.5 8.25l-7.5 7.5-7.5-7.5"
          />
        </svg>
      </button>

      {open && (
        <div className="absolute bottom-full left-1/2 mb-2 -translate-x-1/2 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-700 dark:bg-zinc-800">
          {CHAT_LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => {
                onChange(opt.code);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 px-4 py-2.5 text-left text-xs transition-colors ${
                opt.code === language
                  ? "bg-zinc-100 font-medium text-foreground dark:bg-zinc-700"
                  : "text-zinc-600 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-700/50"
              }`}
            >
              <span className="text-sm leading-none">{opt.flag}</span>
              <span className="whitespace-nowrap">{opt.label}</span>
              {opt.code === language && (
                <svg
                  className="ml-1 h-3.5 w-3.5 shrink-0 text-zinc-900 dark:text-zinc-100"
                  fill="none"
                  viewBox="0 0 24 24"
                  strokeWidth={2.5}
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4.5 12.75l6 6 9-13.5"
                  />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Mobile header with tabs ──────────────────────────────────────────

interface MobileHeaderProps {
  activeTab: "chat" | "sources";
  onTabChange: (tab: "chat" | "sources") => void;
  onMenuOpen: () => void;
  onNewChat: () => void;
  onShare: () => void;
  hasMessages: boolean;
  hasRag: boolean;
  chatReady: boolean;
  sourcesReady: boolean;
  strings: ReturnType<typeof getChatStrings>;
  faqHref: string;
  altarHref: string;
  showTabs?: boolean;
}

function MobileHeader({
  activeTab,
  onTabChange,
  onMenuOpen,
  onNewChat,
  onShare,
  hasMessages,
  hasRag,
  chatReady,
  sourcesReady,
  strings,
  faqHref,
  altarHref,
  showTabs = true,
}: MobileHeaderProps) {
  // Show notification for the tab that has new content but is not currently active.
  const sourcesNotif = activeTab !== "sources" && sourcesReady;
  const chatNotif = activeTab !== "chat" && chatReady;

  return (
    <header className="flex flex-col border-b border-zinc-200 bg-[var(--surface-base)] lg:hidden dark:border-zinc-800">
      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMenuOpen}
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
          <BrandLogo href="/" size={30} showName={false} />
        </div>

        <div className="flex items-center gap-2">
          <Link
            prefetch={false}
            href={faqHref}
            className="hidden text-xs font-medium text-zinc-500 transition-colors hover:text-zinc-700 sm:inline dark:hover:text-zinc-200"
          >
            {strings.popularQuestions}
          </Link>
          <Link
            prefetch={false}
            href={altarHref}
            className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50 text-amber-700 transition-colors hover:bg-amber-100 dark:bg-amber-900/20 dark:text-amber-400 dark:hover:bg-amber-900/30"
            aria-label={strings.altarLink}
            title={strings.altarLink}
          >
            <svg className="h-[19px] w-[19px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 3c.5 3-2.5 4.5-2.5 8a2.5 2.5 0 0 0 5 0c0-1.2-.5-2-1-2.8 2.3 1 4 3.3 4 6.3a5.5 5.5 0 0 1-11 0C6.5 9.5 10 7.5 12 3Z" />
              <path d="M5 21h14" />
            </svg>
          </Link>
          <button
            type="button"
            onClick={onShare}
            disabled={!hasMessages}
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-400 dark:hover:bg-zinc-800"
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
          <button
            type="button"
            onClick={onNewChat}
            className="flex h-8 w-8 items-center justify-center rounded-md text-zinc-600 transition-colors hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            aria-label="New chat"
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
                d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
              />
            </svg>
          </button>
        </div>
      </div>

      {/* Tab bar (sermon search only: Bible search has no passages) */}
      {showTabs && <nav
        className="flex border-t border-zinc-100 dark:border-zinc-800"
        role="tablist"
        aria-label="Chat panels"
      >
        {/* Chat tab */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "chat"}
          onClick={() => onTabChange("chat")}
          className={`relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-all ${
            activeTab === "chat"
              ? "border-b-2 border-zinc-900 text-foreground dark:border-zinc-100"
              : chatReady
                ? "mobile-ready-tab border-b-2 border-blue-400 text-blue-700 dark:border-blue-500 dark:text-blue-300"
                : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          }`}
        >
          {/* Chat icon */}
          <svg
            className={`h-3.5 w-3.5 shrink-0 ${chatReady ? "mobile-ready-icon" : ""}`}
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={activeTab === "chat" ? 2 : 1.5}
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.625 12a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H8.25m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0H12m4.125 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 0 1-2.555-.337A5.972 5.972 0 0 1 5.41 20.97a5.969 5.969 0 0 1-.474-.065 4.48 4.48 0 0 0 .978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25Z"
            />
          </svg>
          <span>{strings.chatTab}</span>
          {/* "New" badge when chat result just arrived */}
          {chatNotif && (
            <span className="mobile-ready-badge inline-flex items-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white shadow-sm dark:bg-blue-500">
              NEW
            </span>
          )}
        </button>

        {/* Sources tab */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sources"}
          onClick={() => onTabChange("sources")}
          className={`relative flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition-all ${
            activeTab === "sources"
              ? "border-b-2 border-zinc-900 text-foreground dark:border-zinc-100"
              : sourcesReady
                ? "mobile-ready-tab border-b-2 border-blue-400 text-blue-700 dark:border-blue-500 dark:text-blue-300"
                : "text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300"
          }`}
        >
          {/* Sources / book icon — swells when ready */}
          <span className={`relative shrink-0 ${sourcesReady ? "mobile-ready-icon" : ""}`}>
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={activeTab === "sources" ? 2 : 1.5}
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6.042A8.967 8.967 0 0 0 6 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 0 1 6 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 0 1 6-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0 0 18 18a8.967 8.967 0 0 0-6 2.292m0-14.25v14.25"
              />
            </svg>
            {/* Persistent green dot when rag is available but not yet "ready-notif" */}
            {hasRag && !sourcesReady && activeTab !== "sources" && (
              <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-green-500" />
            )}
          </span>
          <span>{strings.passagesTab}</span>
          {/* "NEW" badge when sources just arrived */}
          {sourcesNotif && (
            <span className="mobile-ready-badge inline-flex items-center rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-white shadow-sm dark:bg-blue-500">
              NEW
            </span>
          )}
        </button>
      </nav>}

    </header>
  );
}
