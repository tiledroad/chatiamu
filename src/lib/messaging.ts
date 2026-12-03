import { supabase } from "@/integrations/supabase/client";
import type { Database, Tables } from "@/integrations/supabase/types";
import { compareConversationOrder } from "@/lib/chat-data";

const CHAT_MEDIA_BUCKET = "chatiamu-chat-media";
const PROFILE_PHOTO_BUCKET = "chatiamu-profile-photos";
const MESSAGE_COLUMNS =
  "id, user_id, conversation_id, thread_id, body, created_at, message_type, edited_at, reply_to_message_id, forwarded_from_name, forwarded_from_sent_at, delivery_status, delivered_at, read_at, deleted_for_everyone_at, delete_undo_until, deleted_by";

export type MemberProfile = Tables<"profiles">;
export type ThreadMatch = Tables<"chat_matches">;
export type MessageRow = Tables<"chat_messages">;
export type ReactionRow = Tables<"chat_message_reactions">;

export type MessageAttachment = Tables<"chat_message_attachments"> & {
  signedUrl: string | null;
};

export type ReplyPreview = {
  id: string;
  userId: string;
  body: string;
  messageType: string;
  createdAt: string;
};

export type RichMessage = MessageRow & {
  attachments: Array<MessageAttachment>;
  reactions: Array<{ emoji: string; count: number; reactedByMe: boolean }>;
  isPinnedByMe: boolean;
  isPinnedForEveryone: boolean;
  replyPreview: ReplyPreview | null;
};

export type MessagePreview = Pick<
  MessageRow,
  "id" | "user_id" | "body" | "created_at" | "message_type" | "edited_at" | "delivery_status"
>;

export type ThreadSummary = {
  id: string;
  matchedAt: string;
  member: MemberProfile;
  isPinned: boolean;
  lastMessageAt: string;
  lastMessage: MessagePreview | null;
  unread: boolean;
};

export type PendingDeletion = {
  messageId: string;
  threadId: string;
  scope: "me" | "everyone";
  undoUntil: string;
};

export type MessagingWorkspaceSnapshot = {
  profile: MemberProfile;
  threads: Array<ThreadSummary>;
  incomingLikes: Array<MemberProfile>;
  outgoingLikes: Array<MemberProfile>;
  outgoingLikeIds: Array<string>;
  pendingDeletions: Array<PendingDeletion>;
  sortOrder: "newest" | "oldest";
};

export type MessageCursor = {
  createdAt: string;
  id: string;
};

export type NewMessage = {
  messageId: string;
  threadId: string;
  body: string;
  messageType: "text" | "image" | "video" | "audio";
  replyToMessageId: string | null;
  forwardedFromName: string | null;
  forwardedFromSentAt: string | null;
};

export function canEditWithin48Hours(createdAt: string, now = Date.now()): boolean {
  return Date.parse(createdAt) + 48 * 60 * 60 * 1000 > now;
}

export function canUndoWithinFiveSeconds(undoUntil: string, now = Date.now()): boolean {
  return Date.parse(undoUntil) > now;
}

export function canDeleteForEveryone(senderId: string, viewerId: string): boolean {
  return senderId === viewerId;
}

export function getMessageCursor(message: RichMessage | undefined): MessageCursor | null {
  if (message === undefined) {
    return null;
  }
  return { createdAt: message.created_at, id: message.id };
}

export function sortThreadSummaries(
  threads: Array<ThreadSummary>,
  sortOrder: "newest" | "oldest",
): Array<ThreadSummary> {
  return threads
    .map((thread, index) => ({ thread, index }))
    .toSorted((first, second) =>
      compareConversationOrder(
        {
          isPinned: first.thread.isPinned,
          lastMessageAt: first.thread.lastMessageAt,
          fallbackOrder: first.index,
        },
        {
          isPinned: second.thread.isPinned,
          lastMessageAt: second.thread.lastMessageAt,
          fallbackOrder: second.index,
        },
        sortOrder,
      ),
    )
    .map(({ thread }) => thread);
}

function errorMessage(error: { message: string } | null, fallback: string): string {
  if (error === null) {
    return fallback;
  }
  return error.message;
}

export async function ensureMemberProfile(userId: string): Promise<MemberProfile> {
  const existing = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (existing.error !== null) {
    throw new Error("Your member profile could not be loaded.");
  }
  if (existing.data !== null) {
    return existing.data;
  }

  const displayName = "CHATIAMU member";
  const username = `member_${userId.replaceAll("-", "").slice(0, 12)}`;
  const created = await supabase
    .from("profiles")
    .insert({ id: userId, display_name: displayName, username })
    .select("*")
    .single();
  if (created.error === null) {
    return created.data;
  }

  const retried = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (retried.error === null && retried.data !== null) {
    return retried.data;
  }
  throw new Error("Your member profile could not be created.");
}

export async function updateMemberProfile(
  userId: string,
  displayName: string,
  username: string,
  bio: string,
  isDiscoverable: boolean,
): Promise<MemberProfile> {
  const result = await supabase
    .from("profiles")
    .update({
      display_name: displayName.trim(),
      username: username.trim().toLowerCase(),
      bio: bio.trim(),
      is_discoverable: isDiscoverable,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId)
    .select("*")
    .single();
  if (result.error !== null) {
    if (result.error.message.includes("30 days")) {
      throw new Error("Usernames can only be changed once every 30 days.");
    }
    throw new Error("Your profile could not be saved. Check that your username is available.");
  }
  return result.data;
}

export async function updateUsernameDiscovery(
  userId: string,
  enabled: boolean,
): Promise<MemberProfile> {
  const result = await supabase
    .from("profiles")
    .update({ username_search_enabled: enabled, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("*")
    .single();
  if (result.error !== null) {
    throw new Error("Your username privacy setting couldn’t be saved.");
  }
  return result.data;
}

export async function updateMemberProfilePhoto(userId: string, file: File): Promise<MemberProfile> {
  const acceptedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/heic"]);
  if (!acceptedTypes.has(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a JPEG, PNG, WebP, or HEIC photo under 5 MB.");
  }

  const current = await supabase
    .from("profiles")
    .select("avatar_path")
    .eq("id", userId)
    .maybeSingle();
  if (current.error !== null || current.data === null) {
    throw new Error("Your profile photo couldn’t be updated.");
  }

  const previousPath = current.data.avatar_path;
  const path = `avatars/${crypto.randomUUID()}`;
  const uploaded = await supabase.storage.from(PROFILE_PHOTO_BUCKET).upload(path, file, {
    cacheControl: "0",
    contentType: file.type,
    upsert: true,
  });
  if (uploaded.error !== null) {
    throw new Error("Your profile photo couldn’t be uploaded. Please try again.");
  }

  const result = await supabase
    .from("profiles")
    .update({ avatar_path: path, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select("*")
    .single();
  if (result.error !== null) {
    throw new Error("Your profile photo couldn’t be saved.");
  }
  if (previousPath !== null && previousPath !== path) {
    await supabase.storage.from(PROFILE_PHOTO_BUCKET).remove([previousPath]);
  }
  return result.data;
}

export async function loadMessagingWorkspace(userId: string): Promise<MessagingWorkspaceSnapshot> {
  const [profileResult, firstMatchResult, secondMatchResult, incomingResult, outgoingResult, conversationResult, memberResult, preferenceResult, pendingResult] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).single(),
      supabase.from("chat_matches").select("user_one, user_two, thread_id, matched_at").eq("user_one", userId),
      supabase.from("chat_matches").select("user_one, user_two, thread_id, matched_at").eq("user_two", userId),
      supabase.from("chat_likes").select("from_user_id").eq("to_user_id", userId),
      supabase.from("chat_likes").select("to_user_id").eq("from_user_id", userId),
      supabase.from("chat_conversations").select("id, is_pinned, last_message_at").eq("user_id", userId),
      supabase.from("chat_thread_members").select("thread_id, last_read_at").eq("user_id", userId),
      supabase.from("chat_preferences").select("sort_order").eq("user_id", userId).maybeSingle(),
      supabase.rpc("chat_get_pending_deletions"),
    ]);

  if (
    profileResult.error !== null ||
    firstMatchResult.error !== null ||
    secondMatchResult.error !== null ||
    incomingResult.error !== null ||
    outgoingResult.error !== null ||
    conversationResult.error !== null ||
    memberResult.error !== null ||
    preferenceResult.error !== null ||
    pendingResult.error !== null
  ) {
    throw new Error("Your conversations could not be loaded. Please try again.");
  }

  const matches = [...(firstMatchResult.data ?? []), ...(secondMatchResult.data ?? [])];
  const threadIds = matches.map((match) => match.thread_id);
  const memberIds = Array.from(
    new Set(
      matches.map((match) => (match.user_one === userId ? match.user_two : match.user_one)),
    ),
  );
  const previewResult =
    threadIds.length === 0
      ? { data: [], error: null }
      : await supabase
          .from("chat_messages")
          .select("id, user_id, body, created_at, message_type, edited_at, delivery_status, thread_id")
          .in("thread_id", threadIds)
          .order("created_at", { ascending: false })
          .limit(500);
  const profileRowsResult =
    memberIds.length === 0
      ? null
      : await supabase.from("profiles").select("*").in("id", memberIds);
  if (
    previewResult.error !== null ||
    (profileRowsResult !== null && profileRowsResult.error !== null)
  ) {
    throw new Error("Your conversations could not be loaded. Please try again.");
  }

  const memberProfiles = profileRowsResult?.data ?? [];
  const profileById = new Map<string, MemberProfile>();
  for (const profile of memberProfiles) {
    profileById.set(profile.id, profile);
  }
  const incomingIds = Array.from(new Set((incomingResult.data ?? []).map((like) => like.from_user_id)));
  const incomingProfilesResult =
    incomingIds.length === 0
      ? { data: [], error: null }
      : await supabase.from("profiles").select("*").in("id", incomingIds);
  const outgoingIds = Array.from(new Set((outgoingResult.data ?? []).map((like) => like.to_user_id)));
  const outgoingProfilesResult =
    outgoingIds.length === 0
      ? { data: [], error: null }
      : await supabase.from("profiles").select("*").in("id", outgoingIds);
  if (incomingProfilesResult.error !== null || outgoingProfilesResult.error !== null) {
    throw new Error("Your likes could not be loaded.");
  }

  const conversationById = new Map<string, { id: string; is_pinned: boolean; last_message_at: string }>();
  for (const conversation of conversationResult.data ?? []) {
    conversationById.set(conversation.id, conversation);
  }
  const lastReadByThread = new Map<string, string | null>();
  for (const member of memberResult.data ?? []) {
    lastReadByThread.set(member.thread_id, member.last_read_at);
  }
  const latestByThread = new Map<string, MessagePreview>();
  for (const preview of previewResult.data ?? []) {
    if (preview.thread_id !== null && !latestByThread.has(preview.thread_id)) {
      latestByThread.set(preview.thread_id, preview);
    }
  }

  const threads = matches.flatMap((match) => {
    const memberId = match.user_one === userId ? match.user_two : match.user_one;
    const member = profileById.get(memberId);
    if (member === undefined) {
      return [];
    }
    const lastMessage = latestByThread.get(match.thread_id) ?? null;
    const readAt = lastReadByThread.get(match.thread_id) ?? null;
    const conversation = conversationById.get(match.thread_id);
    return [
      {
        id: match.thread_id,
        matchedAt: match.matched_at,
        member,
        isPinned: conversation?.is_pinned ?? false,
        lastMessageAt: lastMessage?.created_at ?? conversation?.last_message_at ?? match.matched_at,
        lastMessage,
        unread:
          lastMessage !== null &&
          lastMessage.user_id !== userId &&
          (readAt === null || lastMessage.created_at > readAt),
      },
    ];
  });

  const pendingDeletions: Array<PendingDeletion> = (pendingResult.data ?? []).map((pending) => ({
    messageId: pending.message_id,
    threadId: pending.thread_id,
    scope: pending.delete_scope === "everyone" ? "everyone" : "me",
    undoUntil: pending.undo_until,
  }));

  return {
    profile: profileResult.data,
    threads,
    incomingLikes: incomingProfilesResult.data ?? [],
    outgoingLikes: outgoingProfilesResult.data ?? [],
    outgoingLikeIds: outgoingIds,
    pendingDeletions,
    sortOrder: preferenceResult.data?.sort_order === "oldest" ? "oldest" : "newest",
  };
}

type MessageDetailsRow = Pick<
  MessageRow,
  | "id"
  | "user_id"
  | "conversation_id"
  | "thread_id"
  | "body"
  | "created_at"
  | "message_type"
  | "edited_at"
  | "reply_to_message_id"
  | "forwarded_from_name"
  | "forwarded_from_sent_at"
  | "delivery_status"
  | "delivered_at"
  | "read_at"
  | "deleted_for_everyone_at"
  | "delete_undo_until"
  | "deleted_by"
>;

async function addMessageDetails(
  rows: Array<MessageDetailsRow>,
  userId: string,
): Promise<Array<RichMessage>> {
  const messageIds = rows.map((row) => row.id);
  const replyIds = Array.from(
    new Set(rows.flatMap((row) => (row.reply_to_message_id === null ? [] : [row.reply_to_message_id]))),
  );
  const [attachmentsResult, reactionsResult, repliesResult, personalPinsResult, sharedPinsResult] = await Promise.all([
    messageIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("chat_message_attachments").select("*").in("message_id", messageIds).eq("uploaded", true),
    messageIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("chat_message_reactions").select("*").in("message_id", messageIds),
    replyIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("chat_messages")
          .select("id, user_id, body, message_type, created_at")
          .in("id", replyIds),
    messageIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("chat_message_user_pins").select("message_id").in("message_id", messageIds),
    messageIds.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("chat_message_shared_pins").select("message_id").in("message_id", messageIds),
  ]);
  if (
    attachmentsResult.error !== null ||
    reactionsResult.error !== null ||
    repliesResult.error !== null ||
    personalPinsResult.error !== null ||
    sharedPinsResult.error !== null
  ) {
    throw new Error("Some message details could not be loaded.");
  }

  const signedAttachments = await Promise.all(
    (attachmentsResult.data ?? []).map(async (attachment) => {
      const signed = await supabase.storage
        .from(CHAT_MEDIA_BUCKET)
        .createSignedUrl(attachment.storage_path, 60 * 60);
      return {
        id: attachment.id,
        message_id: attachment.message_id,
        storage_path: attachment.storage_path,
        media_type: attachment.media_type,
        file_name: attachment.file_name,
        file_size: attachment.file_size,
        uploaded: attachment.uploaded,
        created_at: attachment.created_at,
        signedUrl: signed.error === null ? signed.data.signedUrl : null,
      };
    }),
  );
  const attachmentsByMessage = new Map<string, Array<MessageAttachment>>();
  for (const withUrl of signedAttachments) {
    const messageId = withUrl.message_id;
    const current = attachmentsByMessage.get(messageId) ?? [];
    current.push(withUrl);
    attachmentsByMessage.set(messageId, current);
  }

  const reactionsByMessage = new Map<string, Array<ReactionRow>>();
  for (const reaction of reactionsResult.data ?? []) {
    const current = reactionsByMessage.get(reaction.message_id) ?? [];
    current.push(reaction);
    reactionsByMessage.set(reaction.message_id, current);
  }
  const replyById = new Map<string, ReplyPreview>();
  for (const reply of repliesResult.data ?? []) {
    replyById.set(reply.id, {
      id: reply.id,
      userId: reply.user_id,
      body: reply.body,
      messageType: reply.message_type,
      createdAt: reply.created_at,
    });
  }
  const personalPinIds = new Set((personalPinsResult.data ?? []).map((pin) => pin.message_id));
  const sharedPinIds = new Set((sharedPinsResult.data ?? []).map((pin) => pin.message_id));

  return rows.map((row) => {
    const messageReactions = reactionsByMessage.get(row.id) ?? [];
    const emojis = Array.from(new Set(messageReactions.map((reaction) => reaction.emoji)));
    const reactions = emojis.map((emoji) => {
      const users = messageReactions.filter((reaction) => reaction.emoji === emoji);
      return {
        emoji,
        count: users.length,
        reactedByMe: users.some((reaction) => reaction.user_id === userId),
      };
    });
    return {
      ...row,
      attachments: attachmentsByMessage.get(row.id) ?? [],
      reactions,
      isPinnedByMe: personalPinIds.has(row.id),
      isPinnedForEveryone: sharedPinIds.has(row.id),
      replyPreview: row.reply_to_message_id === null ? null : (replyById.get(row.reply_to_message_id) ?? null),
    };
  });
}

export async function loadThreadMessages(
  threadId: string,
  userId: string,
  limit: number,
  before: MessageCursor | null = null,
): Promise<Array<RichMessage>> {
  let request = supabase
    .from("chat_messages")
    .select(MESSAGE_COLUMNS)
    .eq("thread_id", threadId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);
  if (before !== null) {
    request = request.or(
      `created_at.lt.${before.createdAt},and(created_at.eq.${before.createdAt},id.lt.${before.id})`,
    );
  }
  const result = await request;
  if (result.error !== null) {
    throw new Error("Messages could not be loaded.");
  }
  const ascending = result.data.toReversed();
  return addMessageDetails(ascending, userId);
}

export async function loadMessageById(
  threadId: string,
  messageId: string,
  userId: string,
): Promise<RichMessage | null> {
  const result = await supabase
    .from("chat_messages")
    .select(MESSAGE_COLUMNS)
    .eq("thread_id", threadId)
    .eq("id", messageId)
    .maybeSingle();
  if (result.error !== null) {
    throw new Error("That message could not be opened.");
  }
  if (result.data === null) {
    return null;
  }
  const details = await addMessageDetails([result.data], userId);
  return details[0] ?? null;
}

export async function searchThreadMessages(
  threadId: string,
  userId: string,
  search: string,
): Promise<Array<RichMessage>> {
  const cleanSearch = search.trim();
  if (cleanSearch.length === 0) {
    return [];
  }
  const result = await supabase
    .from("chat_messages")
    .select(MESSAGE_COLUMNS)
    .eq("thread_id", threadId)
    .ilike("body", `%${cleanSearch}%`)
    .order("created_at", { ascending: false })
    .limit(100);
  if (result.error !== null) {
    throw new Error("Message search is unavailable right now.");
  }
  return addMessageDetails(result.data.toReversed(), userId);
}

export async function createThreadMessage(message: NewMessage): Promise<void> {
  const args: Database["public"]["Functions"]["chat_create_message"]["Args"] = {
    _message_id: message.messageId,
    _thread_id: message.threadId,
    _body: message.body,
    _message_type: message.messageType,
  };
  if (message.replyToMessageId !== null) {
    Object.assign(args, { _reply_to_message_id: message.replyToMessageId });
  }
  if (message.forwardedFromName !== null) {
    Object.assign(args, { _forwarded_from_name: message.forwardedFromName });
  }
  if (message.forwardedFromSentAt !== null) {
    Object.assign(args, { _forwarded_from_sent_at: message.forwardedFromSentAt });
  }
  const result = await supabase.rpc("chat_create_message", args);
  if (result.error !== null) {
    throw new Error("Your message could not be sent.");
  }
}

export async function editThreadMessage(messageId: string, body: string): Promise<void> {
  const result = await supabase.rpc("chat_edit_message", { _message_id: messageId, _body: body });
  if (result.error !== null) {
    throw new Error("This message can no longer be edited.");
  }
}

export async function setThreadReaction(messageId: string, emoji: string, active: boolean): Promise<void> {
  const result = await supabase.rpc("chat_toggle_reaction", {
    _message_id: messageId,
    _emoji: emoji,
    _active: active,
  });
  if (result.error !== null) {
    throw new Error("Your reaction could not be saved.");
  }
}

export async function setThreadMessagePin(messageId: string, scope: "me" | "everyone", pinned: boolean): Promise<void> {
  const result = await supabase.rpc("chat_set_message_pin", {
    _message_id: messageId,
    _scope: scope,
    _pinned: pinned,
  });
  if (result.error !== null) {
    throw new Error("Your pin change could not be saved.");
  }
}

export async function deleteThreadMessage(messageId: string, scope: "me" | "everyone"): Promise<string> {
  const result = await supabase.rpc("chat_delete_message", { _message_id: messageId, _scope: scope });
  if (result.error !== null) {
    throw new Error("This message could not be deleted.");
  }
  return result.data;
}

export async function undoThreadMessageDeletion(messageId: string, scope: "me" | "everyone"): Promise<boolean> {
  const result = await supabase.rpc("chat_undo_message_deletion", { _message_id: messageId, _scope: scope });
  if (result.error !== null) {
    throw new Error("Undo is no longer available for this message.");
  }
  return result.data;
}

export async function getPendingDeletions(): Promise<Array<PendingDeletion>> {
  const result = await supabase.rpc("chat_get_pending_deletions");
  if (result.error !== null) {
    throw new Error("Pending message actions could not be restored.");
  }
  return result.data.map((pending) => ({
    messageId: pending.message_id,
    threadId: pending.thread_id,
    scope: pending.delete_scope === "everyone" ? "everyone" : "me",
    undoUntil: pending.undo_until,
  }));
}

export async function attachToMessage(
  messageId: string,
  storagePath: string,
  mediaType: "image" | "video" | "audio",
  fileName: string,
  fileSize: number,
): Promise<string> {
  const result = await supabase.rpc("chat_add_attachment", {
    _message_id: messageId,
    _storage_path: storagePath,
    _media_type: mediaType,
    _file_name: fileName,
    _file_size: fileSize,
  });
  if (result.error !== null) {
    throw new Error("This attachment could not be prepared.");
  }
  return result.data;
}

export async function finalizeMessageAttachment(attachmentId: string): Promise<void> {
  const result = await supabase.rpc("chat_finalize_attachment", { _attachment_id: attachmentId });
  if (result.error !== null) {
    throw new Error("The attachment upload could not be confirmed.");
  }
}

export async function removeMessageAttachment(attachmentId: string): Promise<void> {
  const result = await supabase.rpc("chat_remove_attachment", { _attachment_id: attachmentId });
  if (result.error !== null) {
    throw new Error("The incomplete attachment could not be removed.");
  }
}

export async function markThreadDelivered(threadId: string): Promise<void> {
  const result = await supabase.rpc("chat_mark_thread_delivered", { _thread_id: threadId });
  if (result.error !== null) {
    throw new Error("Message delivery could not be updated.");
  }
}

export async function markThreadRead(threadId: string): Promise<void> {
  const result = await supabase.rpc("chat_mark_thread_read", { _thread_id: threadId });
  if (result.error !== null) {
    throw new Error("Read status could not be updated.");
  }
}

export async function likeMemberByChatiamuId(
  targetChatiamuId: string,
): Promise<{ matched: boolean; threadId: string | null }> {
  const result = await supabase.rpc("identity_like_member", {
    _target_chatiamu_id: targetChatiamuId,
  });
  if (result.error !== null) {
    throw new Error(errorMessage(result.error, "Your like could not be sent."));
  }
  const match = result.data[0];
  if (match === undefined) {
    throw new Error("Your like could not be confirmed.");
  }
  return { matched: match.matched, threadId: match.thread_id };
}

export async function updateThreadDraft(userId: string, threadId: string, body: string): Promise<void> {
  if (body.length === 0) {
    const removed = await supabase
      .from("chat_drafts")
      .delete()
      .eq("user_id", userId)
      .eq("thread_id", threadId);
    if (removed.error !== null) {
      throw new Error("Your draft could not be removed.");
    }
    return;
  }
  const saved = await supabase.from("chat_drafts").upsert(
    { user_id: userId, thread_id: threadId, body, updated_at: new Date().toISOString() },
    { onConflict: "user_id,thread_id" },
  );
  if (saved.error !== null) {
    throw new Error("Your draft could not be saved.");
  }
}

export async function loadThreadDraft(userId: string, threadId: string): Promise<string> {
  const result = await supabase
    .from("chat_drafts")
    .select("body")
    .eq("user_id", userId)
    .eq("thread_id", threadId)
    .maybeSingle();
  if (result.error !== null) {
    throw new Error("Your draft could not be restored.");
  }
  return result.data?.body ?? "";
}

export async function setConversationPinned(userId: string, threadId: string, isPinned: boolean): Promise<void> {
  const result = await supabase
    .from("chat_conversations")
    .update({ is_pinned: isPinned })
    .eq("user_id", userId)
    .eq("id", threadId);
  if (result.error !== null) {
    throw new Error("Your conversation pin could not be saved.");
  }
}

export async function setInboxSortOrder(userId: string, sortOrder: "newest" | "oldest"): Promise<void> {
  const result = await supabase
    .from("chat_preferences")
    .upsert({ user_id: userId, sort_order: sortOrder, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (result.error !== null) {
    throw new Error("Your inbox order could not be saved.");
  }
}

export function getAttachmentBucket(): string {
  return CHAT_MEDIA_BUCKET;
}