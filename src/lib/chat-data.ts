import { supabase } from "@/integrations/supabase/client";

export type ChatSortOrder = "newest" | "oldest";

export type SavedConversation = {
  id: string;
  isPinned: boolean;
  lastMessageAt: string;
};

export type SavedMessage = {
  id: string;
  conversationId: string;
  text: string;
  createdAt: string;
};

export type ChatDataSnapshot = {
  conversations: Array<SavedConversation>;
  messages: Array<SavedMessage>;
  sortOrder: ChatSortOrder;
};

export type ConversationOrderItem = {
  isPinned: boolean;
  lastMessageAt: string | null;
  fallbackOrder: number;
};

export function compareConversationOrder(
  first: ConversationOrderItem,
  second: ConversationOrderItem,
  sortOrder: ChatSortOrder,
): number {
  if (first.isPinned !== second.isPinned) {
    return first.isPinned ? -1 : 1;
  }

  if (first.lastMessageAt !== null && second.lastMessageAt !== null) {
    if (first.lastMessageAt !== second.lastMessageAt) {
      return sortOrder === "newest"
        ? second.lastMessageAt.localeCompare(first.lastMessageAt)
        : first.lastMessageAt.localeCompare(second.lastMessageAt);
    }
  } else if (first.lastMessageAt !== null) {
    return sortOrder === "newest" ? -1 : 1;
  } else if (second.lastMessageAt !== null) {
    return sortOrder === "newest" ? 1 : -1;
  }

  return first.fallbackOrder - second.fallbackOrder;
}

async function getSignedInUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error !== null || data.user === null) {
    throw new Error("Sign in to save your chats.");
  }
  return data.user.id;
}

export async function loadChatData(): Promise<ChatDataSnapshot> {
  const [conversationResult, messageResult, preferenceResult] = await Promise.all([
    supabase
      .from("chat_conversations")
      .select("id, is_pinned, last_message_at")
      .order("last_message_at", { ascending: false }),
    supabase
      .from("chat_messages")
      .select("id, conversation_id, body, created_at")
      .order("created_at", { ascending: true }),
    supabase.from("chat_preferences").select("sort_order").maybeSingle(),
  ]);

  if (
    conversationResult.error !== null ||
    messageResult.error !== null ||
    preferenceResult.error !== null
  ) {
    throw new Error("Your saved chats could not be loaded.");
  }

  const conversations = conversationResult.data ?? [];
  const messages = messageResult.data ?? [];
  const sortOrder = preferenceResult.data?.sort_order === "oldest" ? "oldest" : "newest";

  return {
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      isPinned: conversation.is_pinned,
      lastMessageAt: conversation.last_message_at,
    })),
    messages: messages.map((message) => ({
      id: message.id,
      conversationId: message.conversation_id,
      text: message.body,
      createdAt: message.created_at,
    })),
    sortOrder,
  };
}

export async function ensureChatConversation(conversationId: string): Promise<void> {
  const userId = await getSignedInUserId();
  const { error } = await supabase.from("chat_conversations").upsert(
    { user_id: userId, id: conversationId },
    { onConflict: "user_id,id", ignoreDuplicates: true },
  );

  if (error !== null) {
    throw new Error("Your conversation could not be saved.");
  }
}

export async function saveChatPin(conversationId: string, isPinned: boolean): Promise<void> {
  const userId = await getSignedInUserId();
  const { error } = await supabase.from("chat_conversations").upsert(
    { user_id: userId, id: conversationId, is_pinned: isPinned },
    { onConflict: "user_id,id" },
  );

  if (error !== null) {
    throw new Error("Your pin change could not be saved.");
  }
}

export async function saveChatSortOrder(sortOrder: ChatSortOrder): Promise<void> {
  const userId = await getSignedInUserId();
  const { error } = await supabase.from("chat_preferences").upsert(
    { user_id: userId, sort_order: sortOrder, updated_at: new Date().toISOString() },
    { onConflict: "user_id" },
  );

  if (error !== null) {
    throw new Error("Your chat order could not be saved.");
  }
}

export async function saveChatMessage(
  conversationId: string,
  text: string,
): Promise<SavedMessage> {
  const userId = await getSignedInUserId();
  await ensureChatConversation(conversationId);
  const { data, error } = await supabase
    .from("chat_messages")
    .insert({ user_id: userId, conversation_id: conversationId, body: text })
    .select("id, conversation_id, body, created_at")
    .single();

  if (error !== null || data === null) {
    throw new Error("Your message could not be saved.");
  }

  return {
    id: data.id,
    conversationId: data.conversation_id,
    text: data.body,
    createdAt: data.created_at,
  };
}