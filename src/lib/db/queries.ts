import { createClient } from "@/lib/supabase/client";
import { isFollowupFaqKind, type FollowupFaqKind } from "@/lib/faq/groups";
import { FEATURES } from "@/lib/site/site";
import { adaptAnswerMarkdown } from "@/lib/markdown/adaptAnswerHtml";

export interface ConversationRow {
  id: string;
  user_id: string;
  title: string | null;
  conversation_summary: string | null;
  /** Set when the chat started as a follow-up on a Bible or nature FAQ page. */
  source_faq_kind: FollowupFaqKind | null;
  created_at: string;
  updated_at: string;
}

export interface MessageRow {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface RagRow {
  conversation_id: string;
  rag_context: string;
  retrieval_query: string;
  retrieval_metadata: unknown;
  updated_at: string;
}

export interface NewShareInput {
  id: string;
  shareHash: string;
  conversationId: string;
  ownerId: string;
  language: string;
  cutoffCreatedAt: string;
  titleSnapshot: string | null;
  ragContextSnapshot: string | null;
  retrievalQuerySnapshot: string | null;
  retrievalMetadataSnapshot: unknown;
  conversationSummarySnapshot: string | null;
}

const CONVERSATION_COLUMNS =
  "id, user_id, title, conversation_summary, source_faq_kind, created_at, updated_at" as const;
const MESSAGE_COLUMNS =
  "id, conversation_id, user_id, role, content, created_at" as const;
const RAG_COLUMNS =
  "conversation_id, rag_context, retrieval_query, retrieval_metadata, updated_at" as const;

export async function fetchConversations(
  userId: string,
): Promise<ConversationRow[]> {
  const supabase = createClient();
  // Only return conversations that have at least one assistant reply.
  // The `chat_messages!inner(...)` embed performs a SQL inner join, so
  // conversations without any matching assistant message are excluded.
  // The inner join can return the same conversation multiple times (one
  // per matching child row); we dedupe in JS while preserving order.
  let query = supabase
    .from("conversations")
    .select(`${CONVERSATION_COLUMNS}, chat_messages!inner(id)`)
    .eq("user_id", userId)
    .eq("chat_messages.role", "assistant");
  // Biblevangel lists only Bible and nature chats (one account serves both sites).
  if (!FEATURES.sermonSearch) query = query.not("source_faq_kind", "is", null);
  const { data, error } = await query.order("updated_at", { ascending: false });

  if (error) throw error;
  if (!data) return [];

  const seen = new Set<string>();
  const unique: ConversationRow[] = [];
  for (const row of data) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    // Strip the embedded chat_messages array — callers only expect ConversationRow.
    const { chat_messages: _embedded, ...rest } = row as ConversationRow & {
      chat_messages?: unknown;
    };
    void _embedded;
    unique.push(rest);
  }
  return unique;
}

export async function fetchConversation(
  conversationId: string,
): Promise<ConversationRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("conversations")
    .select(CONVERSATION_COLUMNS)
    .eq("id", conversationId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function fetchMessages(
  conversationId: string,
): Promise<MessageRow[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("chat_messages")
    .select(MESSAGE_COLUMNS)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return data ?? [];
}

export async function fetchLatestRag(
  conversationId: string,
): Promise<RagRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("conversation_rag")
    .select(RAG_COLUMNS)
    .eq("conversation_id", conversationId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function createConversation(
  id: string,
  userId: string,
  title: string | null,
  sourceFaqKind: FollowupFaqKind | null = null,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("conversations")
    .upsert(
      { id, user_id: userId, title, ...(sourceFaqKind ? { source_faq_kind: sourceFaqKind } : {}) },
      { onConflict: "id", ignoreDuplicates: true },
    );

  if (error) throw error;
}

export async function saveMessage(
  id: string,
  conversationId: string,
  userId: string,
  role: "user" | "assistant",
  content: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("chat_messages")
    .insert({
      id,
      conversation_id: conversationId,
      user_id: userId,
      role,
      content,
    });

  if (error) throw error;
}

export async function upsertRag(
  conversationId: string,
  ragContext: string,
  retrievalQuery: string,
  retrievalMetadata?: unknown,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("conversation_rag").upsert(
    {
      conversation_id: conversationId,
      rag_context: ragContext,
      retrieval_query: retrievalQuery,
      retrieval_metadata: retrievalMetadata ?? null,
    },
    { onConflict: "conversation_id" },
  );

  if (error) throw error;
}

/** Switching a chat between Sermon and Bible search ("bible" or null). */
export async function updateConversationKind(
  conversationId: string,
  sourceFaqKind: FollowupFaqKind | null,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("conversations")
    .update({ source_faq_kind: sourceFaqKind })
    .eq("id", conversationId);

  if (error) throw error;
}

export async function renameConversation(
  conversationId: string,
  title: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("conversations")
    .update({ title })
    .eq("id", conversationId);

  if (error) throw error;
}

export async function deleteConversation(
  conversationId: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("conversations")
    .delete()
    .eq("id", conversationId);

  if (error) throw error;
}

export interface SeoCacheClientRow {
  slug: string;
  question: string;
  answer_markdown: string;
  rag_context: string;
  conversation_summary: string | null;
  /** The FAQ's group kind when follow-ups are answered from Scripture. */
  followup_kind: FollowupFaqKind | null;
}

export async function fetchSeoPageClient(
  slug: string,
  language = "en",
): Promise<SeoCacheClientRow | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("seo_cache")
    .select("slug, question, answer_markdown, rag_context, conversation_summary, faq_groups(kind)")
    .eq("slug", slug)
    .eq("language", language) // one row per language shares the slug
    .eq("published", true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  const { faq_groups: group, ...row } = data as typeof data & { faq_groups: { kind: string } | null };
  return { ...row, answer_markdown: adaptAnswerMarkdown(row.answer_markdown), followup_kind: isFollowupFaqKind(group?.kind) ? group.kind : null };
}

export async function fetchUserLanguage(
  userId: string,
): Promise<string | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("language")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) throw error;
  return data?.language ?? null;
}

export async function updateUserLanguage(
  userId: string,
  language: string,
): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ language })
    .eq("user_id", userId);
  if (error) throw error;
}

export async function updateConversationAfterTurn(
  conversationId: string,
  summary: string | null,
): Promise<void> {
  const supabase = createClient();

  // Always trigger an UPDATE so the DB trigger auto-sets updated_at = now(),
  // moving this conversation to the top of the sidebar.
  const { error } = await supabase
    .from("conversations")
    .update(
      summary !== null
        ? { conversation_summary: summary }
        : { updated_at: new Date().toISOString() },
    )
    .eq("id", conversationId);

  if (error) throw error;
}

export async function createShare(input: NewShareInput): Promise<void> {
  const supabase = createClient();
  const { error } = await supabase.from("conversation_shares").insert({
    id: input.id,
    share_hash: input.shareHash,
    conversation_id: input.conversationId,
    owner_id: input.ownerId,
    language: input.language,
    cutoff_created_at: input.cutoffCreatedAt,
    title_snapshot: input.titleSnapshot,
    rag_context_snapshot: input.ragContextSnapshot,
    retrieval_query_snapshot: input.retrievalQuerySnapshot,
    retrieval_metadata_snapshot: input.retrievalMetadataSnapshot,
    conversation_summary_snapshot: input.conversationSummarySnapshot,
  });

  if (error) throw error;
}
