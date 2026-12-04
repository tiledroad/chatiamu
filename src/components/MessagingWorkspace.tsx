import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent, ReactElement, SyntheticEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Copy,
  Forward,
  Heart,
  ListFilter,
  LoaderCircle,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Pin,
  Search,
  Send,
  Smile,
  Square,
  Trash2,
  Undo2,
  UserRound,
  X,
} from "lucide-react";

import { REALTIME_SUBSCRIBE_STATES } from "@supabase/supabase-js";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { Button } from "@/components/ui/button";
import { LikeProfileCard } from "@/components/LikeProfileCard";
import { ProfileVisitors } from "@/components/ProfileVisitors";
import type { VisitorsFilter } from "@/lib/profile-visitors";
import { getLikeMemberIds, sortLikeMemberIds } from "@/lib/likes-view";
import type { LikeSortOrder, LikesView } from "@/lib/likes-view";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { UsernameField } from "@/components/UsernameField";
import { supabase } from "@/integrations/supabase/client";
import { searchIdentityProfile } from "@/lib/identity.functions";
import { saveChatNameFn } from "@/lib/messaging.functions";
import { chatContactName, matchesChatName } from "@/lib/chat-names";
import type { MutualMatchCelebration } from "@/components/MatchCelebrationScreen";
import type { IdentityMemberProfile } from "@/lib/identity";
import {
  attachToMessage,
  canDeleteForEveryone,
  canEditWithin48Hours,
  canUndoWithinFiveSeconds,
  createThreadMessage,
  deleteThreadMessage,
  editThreadMessage,
  ensureMemberProfile,
  finalizeMessageAttachment,
  getAttachmentBucket,
  getMessageCursor,
  likeMemberByChatiamuId,
  loadMessageById,
  loadMessagingWorkspace,
  loadThreadDraft,
  loadThreadMessages,
  markThreadDelivered,
  markThreadRead,
  removeMessageAttachment,
  searchThreadMessages,
  setConversationPinned,
  setInboxSortOrder,
  setThreadMessagePin,
  setThreadReaction,
  sortThreadSummaries,
  undoThreadMessageDeletion,
  updateMemberProfile,
  updateThreadDraft,
} from "@/lib/messaging";
import type {
  MemberProfile,
  MessageAttachment,
  MessageCursor,
  MessagePreview,
  MessagingWorkspaceSnapshot,
  PendingDeletion,
  RichMessage,
  ThreadSummary,
} from "@/lib/messaging";
import type { SavedMessage } from "@/lib/chat-data";

const QUICK_REACTIONS = ["❤️", "👍", "😂", "🔥", "🥰", "😮"];
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MESSAGE_PAGE_SIZE = 50;

type WorkspaceTab = "chats" | "people" | "likes" | "visitors";
type LikesFilter = LikesView;
type DeleteScope = "me" | "everyone";

type MessagingWorkspaceProps = {
  initialSection: "chats" | "likes";
  darkMode: boolean;
  userId: string;
  activeThreadId: string | null;
  pinnedConversationIds: Array<string>;
  sortOrder: "newest" | "oldest";
  legacyMessages: Array<SavedMessage>;
  legacyLoading: boolean;
  onOpenThread: (threadId: string | null) => void;
  onMutualMatch: (match: MutualMatchCelebration) => void;
  onToggleConversationPin: (threadId: string) => void;
  onSortOrderChange: (sortOrder: "newest" | "oldest") => void;
  onProfileChange: (profile: MemberProfile) => void;
};

type DeleteDialogState = {
  messageIds: Array<string>;
};

type ForwardDialogState = {
  messageIds: Array<string>;
};

type PendingPinState = {
  messageId: string;
  pinned: boolean;
};

type PendingSendMessage = {
  id: string;
  body: string;
  createdAt: string;
  messageType: "text" | "image" | "video" | "audio";
  status: "sending" | "failed";
};

function memberInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "C";
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}

function messageClock(value: string): string {
  return new Date(value).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function messageDay(value: string): string {
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return "Today";
  }
  return date.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
}

function previewText(message: MessagePreview | null): string {
  if (message === null) {
    return "Your first message is a good place to start.";
  }
  if (message.message_type === "image") {
    return message.body.length > 0 ? `Photo · ${message.body}` : "Photo";
  }
  if (message.message_type === "video") {
    return message.body.length > 0 ? `Video · ${message.body}` : "Video";
  }
  if (message.message_type === "audio") {
    return message.body.length > 0 ? `Voice message · ${message.body}` : "Voice message";
  }
  return message.body;
}

function attachmentKind(file: File): "image" | "video" | "audio" | null {
  if (file.type.startsWith("image/")) {
    return "image";
  }
  if (file.type.startsWith("video/")) {
    return "video";
  }
  if (file.type.startsWith("audio/")) {
    return "audio";
  }
  return null;
}

function messageType(value: string): "text" | "image" | "video" | "audio" | null {
  if (value === "text" || value === "image" || value === "video" || value === "audio") {
    return value;
  }
  return null;
}

function parseMediaType(value: string): "image" | "video" | "audio" | null {
  if (value === "image" || value === "video" || value === "audio") {
    return value;
  }
  return null;
}

function safeExtension(fileName: string): string {
  const pieces = fileName.split(".");
  const extension = pieces.length > 1 ? pieces.at(-1) : "bin";
  return (extension ?? "bin").toLowerCase().replaceAll(/[^a-z0-9]/gu, "").slice(0, 8) || "bin";
}

function signedMessageText(message: RichMessage): string {
  if (message.message_type === "image") {
    return "Photo";
  }
  if (message.message_type === "video") {
    return "Video";
  }
  if (message.message_type === "audio") {
    return "Voice message";
  }
  return message.body;
}

function MemberAvatar({ name, small = false }: { name: string; small?: boolean }): ReactElement {
  return (
    <span className={`member-avatar${small ? " is-small" : ""}`} aria-hidden="true">
      {memberInitials(name)}
    </span>
  );
}

function InboxTabs({
  current,
  onChange,
  incomingCount,
}: {
  current: WorkspaceTab;
  onChange: (tab: WorkspaceTab) => void;
  incomingCount: number;
}): ReactElement {
  return (
    <div className="inbox-tabs messaging-tabs" role="tablist" aria-label="Messages sections">
      <Button
        variant="ghost"
        role="tab"
        aria-selected={current === "chats"}
        className={`inbox-tab${current === "chats" ? " is-active" : ""}`}
        onClick={() => { onChange("chats"); }}
      >
        Chat
      </Button>
      <Button
        variant="ghost"
        role="tab"
        aria-selected={current === "likes"}
        className={`inbox-tab${current === "likes" ? " is-active" : ""}`}
        onClick={() => { onChange("likes"); }}
      >
        Likes
        {incomingCount > 0 ? <span className="inbox-tab-count">{incomingCount}</span> : null}
      </Button>
      <Button
        variant="ghost"
        role="tab"
        aria-selected={current === "visitors"}
        className={`inbox-tab${current === "visitors" ? " is-active" : ""}`}
        onClick={() => { onChange("visitors"); }}
      >
        Visitors
      </Button>
    </div>
  );
}

function MessageStatus({ status }: { status: string }): ReactElement {
  if (status === "sending") {
    return (
      <span className="message-status-copy" data-state="sending" role="status">
        <LoaderCircle className="messaging-spinner" aria-hidden="true" /> Sending
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="message-status-copy" data-state="failed" role="status">
        <X aria-hidden="true" /> Failed
      </span>
    );
  }
  if (status === "read") {
    return <CheckCheck aria-label="Read" />;
  }
  if (status === "delivered") {
    return <CheckCheck aria-label="Delivered" />;
  }
  return <Check aria-label="Sent" />;
}

async function forwardAttachment(
  source: MessageAttachment,
  targetThreadId: string,
  newMessageId: string,
): Promise<void> {
  const supportedMediaType = parseMediaType(source.media_type);
  if (supportedMediaType === null) {
    throw new Error("This media type cannot be forwarded.");
  }
  const bucket = supabase.storage.from(getAttachmentBucket());
  const downloaded = await bucket.download(source.storage_path);
  if (downloaded.error !== null) {
    throw new Error("A media attachment could not be copied.");
  }
  const fileName = `forwarded.${safeExtension(source.file_name)}`;
  const path = `${targetThreadId}/${newMessageId}/${fileName}`;
  const attachmentId = await attachToMessage(
    newMessageId,
    path,
    supportedMediaType,
    source.file_name,
    source.file_size,
  );
  const uploaded = await bucket.upload(path, downloaded.data, { upsert: false });
  if (uploaded.error !== null) {
    await removeMessageAttachment(attachmentId);
    throw new Error("A media attachment could not be copied.");
  }
  await finalizeMessageAttachment(attachmentId);
}

function renderAttachment(attachment: MessageAttachment): ReactElement {
  if (attachment.signedUrl === null) {
    return <span className="message-attachment-missing" key={attachment.id}>Attachment unavailable</span>;
  }
  if (attachment.media_type === "image") {
    return (
      <img
        key={attachment.id}
        className="message-image"
        src={attachment.signedUrl}
        alt={attachment.file_name}
        loading="lazy"
        decoding="async"
      />
    );
  }
  if (attachment.media_type === "video") {
    return (
      <video key={attachment.id} className="message-video" controls preload="metadata">
        <source src={attachment.signedUrl} />
      </video>
    );
  }
  return (
    <audio key={attachment.id} className="message-audio" controls preload="metadata">
      <source src={attachment.signedUrl} />
    </audio>
  );
}

function createPrivateChatSubscription(
  topic: string,
  activeThreadId: string | null,
  scheduleRefresh: (refreshActiveThread: boolean) => void,
  refreshWorkspace: () => void,
  refreshActiveThread: () => void,
): RealtimeChannel {
  let subscribedOnce = false;
  return supabase
    .channel(topic, { config: { private: true } })
    .on("broadcast", { event: "changed" }, () => {
      scheduleRefresh(topic === `chat:${activeThreadId}`);
    })
    .subscribe((subscriptionStatus) => {
      if (subscriptionStatus === REALTIME_SUBSCRIBE_STATES.SUBSCRIBED) {
        if (subscribedOnce) {
          refreshWorkspace();
          if (topic === `chat:${activeThreadId}`) {
            refreshActiveThread();
          }
        }
        subscribedOnce = true;
      }
    });
}

export function MessagingWorkspace({
  userId,
  activeThreadId,
  pinnedConversationIds,
  sortOrder,
  legacyMessages,
  legacyLoading,
  onOpenThread,
  onMutualMatch,
  onToggleConversationPin,
  onSortOrderChange,
  onProfileChange,
  initialSection,
  darkMode,
}: MessagingWorkspaceProps): ReactElement {
  const searchIdentity = useServerFn(searchIdentityProfile);
  const saveChatName = useServerFn(saveChatNameFn);
  const [contactProfileOpen, setContactProfileOpen] = useState(false);
  const [editingContactName, setEditingContactName] = useState(false);
  const [contactNameDraft, setContactNameDraft] = useState("");
  const [savingContactName, setSavingContactName] = useState(false);
  const [contactNameError, setContactNameError] = useState("");
  const [snapshot, setSnapshot] = useState<MessagingWorkspaceSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialSection);
  const [likesFilter, setLikesFilter] = useState<LikesFilter>("received");
  const [likesOrder, setLikesOrder] = useState<LikeSortOrder>("newest");
  const [visitorsFilter, setVisitorsFilter] = useState<VisitorsFilter>("all");
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread">("all");
  const [inboxSearch, setInboxSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [memberResults, setMemberResults] = useState<Array<IdentityMemberProfile>>([]);
  const [memberSearchLoading, setMemberSearchLoading] = useState(false);
  const [messages, setMessages] = useState<Array<RichMessage>>([]);
  const [pendingSendMessages, setPendingSendMessages] = useState<Array<PendingSendMessage>>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [replyingTo, setReplyingTo] = useState<RichMessage | null>(null);
  const [editingMessage, setEditingMessage] = useState<RichMessage | null>(null);
  const [actionMessageId, setActionMessageId] = useState<string | null>(null);
  const [reactionMessageId, setReactionMessageId] = useState<string | null>(null);
  const [selectedMessageIds, setSelectedMessageIds] = useState<Array<string>>([]);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState | null>(null);
  const [forwardDialog, setForwardDialog] = useState<ForwardDialogState | null>(null);
  const [forwardThreadIds, setForwardThreadIds] = useState<Array<string>>([]);
  const [pendingPin, setPendingPin] = useState<PendingPinState | null>(null);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileDiscoverable, setProfileDiscoverable] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearch, setMessageSearch] = useState("");
  const [messageSearchResults, setMessageSearchResults] = useState<Array<RichMessage>>([]);
  const [messageSearchIndex, setMessageSearchIndex] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [pendingDeletions, setPendingDeletions] = useState<Array<PendingDeletion>>([]);
  const [clock, setClock] = useState(Date.now());
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const shouldStickToLatestRef = useRef(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recordingRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<Array<Blob>>([]);
  const messagesRef = useRef<Array<RichMessage>>([]);
  const loadedCountRef = useRef(MESSAGE_PAGE_SIZE);
  const longPressTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const draftSuppressedRef = useRef(false);

  const refreshWorkspace = useCallback(async (): Promise<void> => {
    try {
      const next = await loadMessagingWorkspace(userId);
      setSnapshot(next);
      setPendingDeletions(next.pendingDeletions);
    } catch {
      setStatus("Your conversations could not be refreshed.");
    }
  }, [userId]);

  const refreshActiveThread = useCallback(async (): Promise<void> => {
    if (activeThreadId === null) {
      return;
    }
    try {
      const next = await loadThreadMessages(
        activeThreadId,
        userId,
        Math.max(MESSAGE_PAGE_SIZE, loadedCountRef.current),
      );
      setMessages(next);
    } catch {
      setStatus("Messages could not be refreshed.");
    }
  }, [activeThreadId, userId]);

  useEffect(() => { setActiveTab(initialSection); }, [initialSection]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void (async () => {
      try {
        const profile = await ensureMemberProfile(userId);
        if (active) {
          setProfileName(profile.display_name);
          setProfileUsername(profile.username);
          setProfileBio(profile.bio);
          setProfileDiscoverable(profile.is_discoverable);
        }
        const next = await loadMessagingWorkspace(userId);
        if (active) {
          setSnapshot(next);
          setPendingDeletions(next.pendingDeletions);
          setLoading(false);
          setStatus("");
        }
      } catch {
        if (active) {
          setLoading(false);
          setStatus("Your member profile could not be loaded. Please try again.");
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    let frame: number | null = null;
    if (!messagesLoading && shouldStickToLatestRef.current) {
      frame = window.requestAnimationFrame(() => {
        const transcript = transcriptRef.current;
        if (transcript !== null) {
          transcript.scrollTop = transcript.scrollHeight;
        }
      });
    }
    return () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [messages.length, messagesLoading, pendingSendMessages]);

  useEffect(() => {
    let active = true;
    if (activeThreadId === null) {
      setMessages([]);
      setPendingSendMessages([]);
      setDraftText("");
      setReplyingTo(null);
      setEditingMessage(null);
      setSelectedMessageIds([]);
      setMessageSearchOpen(false);
      setMessagesLoading(false);
    } else {
      setPendingSendMessages([]);
      setMessagesLoading(true);
      loadedCountRef.current = MESSAGE_PAGE_SIZE;
      void (async () => {
        const membership = await supabase
          .from("chat_thread_members")
          .select("thread_id")
          .eq("thread_id", activeThreadId)
          .eq("user_id", userId)
          .maybeSingle();
        if (membership.error !== null || membership.data === null) {
          if (active) {
            setMessages([]);
            setMessagesLoading(false);
            setStatus("Only mutual matches can open this conversation.");
            onOpenThread(null);
          }
          return;
        }
        const [loadedMessages, draft] = await Promise.all([
          loadThreadMessages(activeThreadId, userId, MESSAGE_PAGE_SIZE),
          loadThreadDraft(userId, activeThreadId),
        ]);
        if (!active) {
          return;
        }
        setMessages(loadedMessages);
        setHasMoreMessages(loadedMessages.length === MESSAGE_PAGE_SIZE);
        setDraftText(draft);
        setMessagesLoading(false);
        await markThreadDelivered(activeThreadId);
        await markThreadRead(activeThreadId);
        requestAnimationFrame(() => {
          const transcript = transcriptRef.current;
          if (transcript !== null) {
            transcript.scrollTop = transcript.scrollHeight;
          }
        });
      })().catch(() => {
        if (active) {
          setMessagesLoading(false);
          setStatus("Messages could not be opened.");
        }
      });
    }
    return () => {
      active = false;
    };
  }, [activeThreadId, onOpenThread, userId]);

  useEffect(() => {
    let timer: number | null = null;
    if (activeThreadId !== null && !draftSuppressedRef.current && !messagesLoading) {
      timer = window.setTimeout(() => {
        void updateThreadDraft(userId, activeThreadId, draftText).catch(() => {
          setStatus("Your latest draft could not be synced.");
        });
      }, 350);
    }
    return () => {
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [activeThreadId, draftText, messagesLoading, userId]);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;
    if (activeTab === "people" && snapshot !== null && memberSearch.trim().length >= 3) {
      setMemberSearchLoading(true);
      timer = window.setTimeout(() => {
        void (async () => {
          try {
            const member = await searchIdentity({ data: { query: memberSearch.trim() } });
            if (active) {
              setMemberResults(member === null ? [] : [member]);
            }
          } catch {
            if (active) {
              setStatus("Member search is unavailable right now.");
            }
          } finally {
            if (active) {
              setMemberSearchLoading(false);
            }
          }
        })();
      }, 250);
    } else {
      setMemberResults([]);
      setMemberSearchLoading(false);
    }
    return () => {
      active = false;
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [activeTab, memberSearch, searchIdentity, snapshot]);

  const threadIdKey = useMemo(
    () => snapshot?.threads.map((thread) => thread.id).toSorted().join("|") ?? "",
    [snapshot?.threads],
  );

  useEffect(() => {
    let refreshTimer: number | null = null;
    let refreshThreadQueued = false;
    const channels: Array<RealtimeChannel> = [];
    const refreshWorkspaceFromServer = (): void => {
      void refreshWorkspace();
    };
    const refreshThreadFromServer = (): void => {
      void refreshActiveThread();
    };
    const scheduleRefresh = (refreshThread: boolean): void => {
      refreshThreadQueued = refreshThreadQueued || refreshThread;
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshTimer = window.setTimeout(() => {
        const shouldRefreshThread = refreshThreadQueued;
        refreshThreadQueued = false;
        refreshTimer = null;
        refreshWorkspaceFromServer();
        if (shouldRefreshThread) {
          refreshThreadFromServer();
        }
      }, 160);
    };
    if (snapshot !== null) {
      const topics = new Set([`user:${userId}`]);
      for (const thread of snapshot.threads) {
        topics.add(`chat:${thread.id}`);
      }
      for (const topic of topics) {
        channels.push(
          createPrivateChatSubscription(
            topic,
            activeThreadId,
            scheduleRefresh,
            refreshWorkspaceFromServer,
            refreshThreadFromServer,
          ),
        );
      }
    }
    return () => {
      if (refreshTimer !== null) {
        window.clearTimeout(refreshTimer);
      }
      refreshThreadQueued = false;
      for (const channel of channels) {
        void supabase.removeChannel(channel);
      }
    };
  }, [activeThreadId, refreshActiveThread, refreshWorkspace, snapshot, threadIdKey, userId]);

  useEffect(() => {
    let active = true;
    let timer: number | null = null;
    if (activeThreadId === null || messageSearch.trim().length === 0) {
      setMessageSearchResults([]);
      setMessageSearchIndex(0);
    } else {
      timer = window.setTimeout(() => {
        void (async () => {
          try {
            const results = await searchThreadMessages(activeThreadId, userId, messageSearch);
            if (active) {
              setMessageSearchResults(results);
              setMessageSearchIndex(0);
            }
          } catch {
            if (active) {
              setStatus("Message search is unavailable right now.");
            }
          }
        })();
      }, 220);
    }
    return () => {
      active = false;
      if (timer !== null) {
        window.clearTimeout(timer);
      }
    };
  }, [activeThreadId, messageSearch, userId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClock(Date.now());
      setPendingDeletions((current) => current.filter((item) => canUndoWithinFiveSeconds(item.undoUntil)));
    }, 250);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      const recorder = recordingRef.current;
      if (recorder !== null) {
        recorder.onstop = null;
        for (const track of recorder.stream.getTracks()) {
          track.stop();
        }
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }
    };
  }, []);

  const orderedThreads = useMemo(
    () => sortThreadSummaries(snapshot?.threads ?? [], sortOrder),
    [snapshot?.threads, sortOrder],
  );
  const activeThread = orderedThreads.find((thread) => thread.id === activeThreadId) ?? null;
  const displayedThreads = orderedThreads.filter((thread) => {
    const matchesText = matchesChatName(thread, inboxSearch);
    return matchesText && (inboxFilter === "all" || thread.unread);
  });
  const incomingProfiles = snapshot?.incomingLikes ?? [];
  const outgoingLikeIds = new Set(snapshot?.outgoingLikeIds ?? []);
  const matchedIds = new Set(orderedThreads.map((thread) => thread.member.id));
  const likeIds = getLikeMemberIds(
    likesFilter,
    incomingProfiles.map((member) => member.id),
    snapshot?.outgoingLikeIds ?? [],
    orderedThreads.map((thread) => thread.member.id),
  );
  const likeTimesById = likesFilter === "matched"
    ? Object.fromEntries(orderedThreads.map((thread) => [thread.member.id, thread.matchedAt]))
    : likesFilter === "received"
      ? snapshot?.receivedLikeTimes ?? {}
      : snapshot?.sentLikeTimes ?? {};
  const likeProfileById = new Map([
    ...incomingProfiles,
    ...(snapshot?.outgoingLikes ?? []),
    ...orderedThreads.map((thread) => thread.member),
  ].map((member) => [member.id, member]));
  const likeProfiles = sortLikeMemberIds(likeIds, likeTimesById, likesOrder).flatMap((id) => {
    const member = likeProfileById.get(id);
    return member === undefined ? [] : [member];
  });
  const legacyPrivateMessages = legacyMessages.filter(
    (message) => !isUuid(message.conversationId),
  );
  const activeSharedPin = messages.find((message) => message.isPinnedForEveryone) ?? null;
  const availableUndo = pendingDeletions.filter((item) => canUndoWithinFiveSeconds(item.undoUntil, clock));
  const pendingMessageIds = new Set(pendingSendMessages.map((message) => message.id));

  async function handleProfileSave(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (snapshot === null) {
      return;
    }
    setWorking(true);
    try {
      const profile = await updateMemberProfile(
        userId,
        profileName,
        profileUsername,
        profileBio,
        profileDiscoverable,
      );
      setSnapshot((current) => (current === null ? current : { ...current, profile }));
      onProfileChange(profile);
      setProfileDialogOpen(false);
      setStatus("Your member profile is saved.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Your profile could not be saved.");
    } finally {
      setWorking(false);
    }
  }

  async function handleDiscoverabilityChange(checked: boolean): Promise<void> {
    if (snapshot === null) {
      return;
    }
    setProfileDiscoverable(checked);
    try {
      const profile = await updateMemberProfile(
        userId,
        snapshot.profile.display_name,
        snapshot.profile.username,
        snapshot.profile.bio,
        checked,
      );
      setSnapshot((current) => (current === null ? current : { ...current, profile }));
      onProfileChange(profile);
      setStatus(checked ? "Your profile is visible to members." : "Your profile is hidden from discovery.");
      if (checked) {
        await refreshWorkspace();
      }
    } catch {
      setProfileDiscoverable(!checked);
      setStatus("Your discovery setting could not be changed.");
    }
  }

  async function handleLike(member: MemberProfile | IdentityMemberProfile): Promise<void> {
    if (working) {
      return;
    }
    setWorking(true);
    try {
      const chatiamuId = "chatiamuId" in member ? member.chatiamuId : member.chatiamu_id;
      const displayName = "displayName" in member ? member.displayName : member.display_name;
      const memberPhotoUrl = "avatarUrl" in member ? member.avatarUrl : null;
      const result = await likeMemberByChatiamuId(chatiamuId);
      await refreshWorkspace();
      if (result.matched && result.threadId !== null) {
        setStatus(`You and ${displayName} matched. Say hello whenever you’re ready.`);
        onMutualMatch({
          threadId: result.threadId,
          memberName: displayName,
          memberChatiamuId: chatiamuId,
          memberPhotoUrl,
        });
      } else {
        setStatus(`Like sent to ${displayName}. A match opens chat for both of you.`);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Your like could not be sent.");
    } finally {
      setWorking(false);
    }
  }

  async function toggleConversationPin(thread: ThreadSummary): Promise<void> {
    const currentlyPinned = thread.isPinned || pinnedConversationIds.includes(thread.id);
    try {
      await setConversationPinned(userId, thread.id, !currentlyPinned);
      setSnapshot((current) =>
        current === null
          ? current
          : {
              ...current,
              threads: current.threads.map((item) =>
                item.id === thread.id ? { ...item, isPinned: !currentlyPinned } : item,
              ),
            },
      );
      onToggleConversationPin(thread.id);
    } catch {
      setStatus("Your conversation pin could not be saved.");
    }
  }

  async function changeSortOrder(value: "newest" | "oldest"): Promise<void> {
    onSortOrderChange(value);
    try {
      await setInboxSortOrder(userId, value);
    } catch {
      setStatus("Your inbox order could not be saved.");
    }
  }

  async function loadOlderMessages(): Promise<void> {
    if (activeThreadId === null || loadingOlder || !hasMoreMessages) {
      return;
    }
    const cursor: MessageCursor | null = getMessageCursor(messagesRef.current[0]);
    if (cursor === null) {
      setHasMoreMessages(false);
      return;
    }
    const transcript = transcriptRef.current;
    const previousHeight = transcript?.scrollHeight ?? 0;
    const previousTop = transcript?.scrollTop ?? 0;
    setLoadingOlder(true);
    try {
      const older = await loadThreadMessages(activeThreadId, userId, MESSAGE_PAGE_SIZE, cursor);
      setMessages((current) => {
        const seen = new Set(current.map((message) => message.id));
        return [...older.filter((message) => !seen.has(message.id)), ...current];
      });
      loadedCountRef.current += older.length;
      setHasMoreMessages(older.length === MESSAGE_PAGE_SIZE);
      requestAnimationFrame(() => {
        const currentTranscript = transcriptRef.current;
        if (currentTranscript !== null) {
          currentTranscript.scrollTop = currentTranscript.scrollHeight - previousHeight + previousTop;
        }
      });
    } catch {
      setStatus("Older messages could not be loaded.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function jumpToMessage(messageId: string): Promise<void> {
    const existing = messagesRef.current.find((message) => message.id === messageId);
    if (existing === undefined && activeThreadId !== null) {
      try {
        const target = await loadMessageById(activeThreadId, messageId, userId);
        if (target === null) {
          setStatus("Original message unavailable.");
          return;
        }
        setMessages((current) => {
          if (current.some((message) => message.id === target.id)) {
            return current;
          }
          return [...current, target].toSorted((first, second) => first.created_at.localeCompare(second.created_at));
        });
      } catch {
        setStatus("Original message unavailable.");
        return;
      }
    }
    setHighlightedMessageId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(`#chat-message-${messageId}`);
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    highlightTimerRef.current = window.setTimeout(() => { setHighlightedMessageId(null); }, 2200);
  }

  function toggleSelected(messageId: string): void {
    setSelectedMessageIds((current) =>
      current.includes(messageId)
        ? current.filter((selectedId) => selectedId !== messageId)
        : [...current, messageId],
    );
  }

  function startLongPress(event: PointerEvent<HTMLDivElement>, messageId: string): void {
    if (event.pointerType !== "touch") {
      return;
    }
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
    }
    longPressTimerRef.current = window.setTimeout(() => {
      setActionMessageId(messageId);
      longPressTimerRef.current = null;
    }, 480);
  }

  function stopLongPress(): void {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }

  async function sendTextMessage(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (activeThreadId === null || draftText.trim().length === 0 || isSending) {
      return;
    }
    const text = draftText.trim();
    if (editingMessage !== null) {
      setIsSending(true);
      try {
        await editThreadMessage(editingMessage.id, text);
        setEditingMessage(null);
        draftSuppressedRef.current = true;
        setDraftText("");
        try {
          await updateThreadDraft(userId, activeThreadId, "");
        } finally {
          draftSuppressedRef.current = false;
        }
        await refreshActiveThread();
        await refreshWorkspace();
        setStatus("");
      } catch (error) {
        draftSuppressedRef.current = false;
        setStatus(error instanceof Error ? error.message : "Your edit could not be saved.");
      } finally {
        setIsSending(false);
      }
      return;
    }

    const messageId = crypto.randomUUID();
    shouldStickToLatestRef.current = true;
    setPendingSendMessages((current) => [
      ...current,
      { id: messageId, body: text, createdAt: new Date().toISOString(), messageType: "text", status: "sending" },
    ]);
    setIsSending(true);
    let messageCreated = false;
    try {
      await createThreadMessage({
        messageId,
        threadId: activeThreadId,
        body: text,
        messageType: "text",
        replyToMessageId: replyingTo?.id ?? null,
        forwardedFromName: null,
        forwardedFromSentAt: null,
      });
      messageCreated = true;
      setReplyingTo(null);
      draftSuppressedRef.current = true;
      setDraftText("");
      try {
        await updateThreadDraft(userId, activeThreadId, "");
      } finally {
        draftSuppressedRef.current = false;
      }
      await refreshActiveThread();
      await refreshWorkspace();
      setPendingSendMessages((current) => current.filter((message) => message.id !== messageId));
      setStatus("");
    } catch {
      draftSuppressedRef.current = false;
      if (messageCreated) {
        setPendingSendMessages((current) => current.filter((message) => message.id !== messageId));
        setStatus("Your message was sent, but its draft could not be cleared.");
      } else {
        setPendingSendMessages((current) => current.map((message) =>
          message.id === messageId ? { ...message, status: "failed" } : message,
        ));
        setStatus("");
      }
    } finally {
      setIsSending(false);
    }
  }

  async function sendAttachment(file: File): Promise<void> {
    if (activeThreadId === null) {
      return;
    }
    const mediaType = attachmentKind(file);
    if (mediaType === null) {
      setStatus("Choose an image, video, or audio file.");
      return;
    }
    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      setStatus("Attachments must be smaller than 50 MB.");
      return;
    }
    const messageId = crypto.randomUUID();
    const storagePath = `${activeThreadId}/${messageId}/file.${safeExtension(file.name)}`;
    const caption = draftText.trim();
    shouldStickToLatestRef.current = true;
    setPendingSendMessages((current) => [
      ...current,
      { id: messageId, body: caption, createdAt: new Date().toISOString(), messageType: mediaType, status: "sending" },
    ]);
    setIsSending(true);
    let attachmentId: string | null = null;
    try {
      await createThreadMessage({
        messageId,
        threadId: activeThreadId,
        body: caption,
        messageType: mediaType,
        replyToMessageId: replyingTo?.id ?? null,
        forwardedFromName: null,
        forwardedFromSentAt: null,
      });
      attachmentId = await attachToMessage(
        messageId,
        storagePath,
        mediaType,
        file.name.slice(0, 180) || "Attachment",
        file.size,
      );
      const uploaded = await supabase.storage.from(getAttachmentBucket()).upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });
      if (uploaded.error !== null) {
        throw new Error("This file could not be uploaded.");
      }
      await finalizeMessageAttachment(attachmentId);
    } catch {
      draftSuppressedRef.current = false;
      let cleanupFailed = false;
      if (attachmentId !== null) {
        try {
          const removedFile = await supabase.storage.from(getAttachmentBucket()).remove([storagePath]);
          cleanupFailed = removedFile.error !== null;
        } catch {
          cleanupFailed = true;
        }
        try {
          await removeMessageAttachment(attachmentId);
        } catch {
          cleanupFailed = true;
        }
      }
      setPendingSendMessages((current) => current.map((message) =>
        message.id === messageId ? { ...message, status: "failed" } : message,
      ));
      setStatus(
        cleanupFailed
          ? "This media could not be sent, and its private upload could not be fully cleared."
          : "",
      );
      setIsSending(false);
      return;
    }

    draftSuppressedRef.current = true;
    setDraftText("");
    let draftStatus = "";
    try {
      await updateThreadDraft(userId, activeThreadId, "");
    } catch {
      draftStatus = "Your latest draft could not be synced.";
    } finally {
      draftSuppressedRef.current = false;
    }
    setReplyingTo(null);
    await refreshActiveThread();
    await refreshWorkspace();
    setPendingSendMessages((current) => current.filter((message) => message.id !== messageId));
    setStatus(draftStatus);
    setIsSending(false);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>): void {
    const file = event.currentTarget.files?.item(0);
    event.currentTarget.value = "";
    if (file !== null && file !== undefined) {
      void sendAttachment(file);
    }
  }

  async function startVoiceRecording(): Promise<void> {
    if (navigator.mediaDevices === undefined || window.MediaRecorder === undefined) {
      setStatus("Voice recording is not available in this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingChunksRef.current = [];
      const recorder = new window.MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        recordingRef.current = null;
        setIsRecording(false);
        const blob = new Blob(recordingChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        if (blob.size > 0) {
          void sendAttachment(new File([blob], "voice-message.webm", { type: blob.type }));
        }
      };
      recorder.start();
      recordingRef.current = recorder;
      setIsRecording(true);
      setStatus("Recording voice message…");
    } catch {
      setStatus("Microphone access was not available.");
    }
  }

  function stopVoiceRecording(): void {
    const recorder = recordingRef.current;
    if (recorder !== null && recorder.state === "recording") {
      recorder.stop();
    }
  }

  function openReply(message: RichMessage): void {
    setReplyingTo(message);
    setEditingMessage(null);
    const composer = document.querySelector<HTMLElement>(".chat-composer-input");
    composer?.focus();
  }

  async function toggleReaction(message: RichMessage, emoji: string): Promise<void> {
    const active = !message.reactions.some(
      (reaction) => reaction.emoji === emoji && reaction.reactedByMe,
    );
    try {
      await setThreadReaction(message.id, emoji, active);
      await refreshActiveThread();
      setReactionMessageId(null);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Your reaction could not be saved.");
    }
  }

  async function copySelectedMessages(messageIds: Array<string>): Promise<void> {
    const text = messagesRef.current
      .filter((message) => messageIds.includes(message.id) && message.body.length > 0)
      .map((message) => message.body)
      .join("\n");
    if (text.length === 0) {
      setStatus("These messages do not contain text to copy.");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Message text copied.");
      setSelectedMessageIds([]);
    } catch {
      setStatus("Clipboard access is not available.");
    }
  }

  async function confirmDelete(scope: DeleteScope): Promise<void> {
    if (deleteDialog === null) {
      return;
    }
    const targetIds = deleteDialog.messageIds;
    if (
      scope === "everyone" &&
      targetIds.some((messageId) => {
        const message = messagesRef.current.find((item) => item.id === messageId);
        return message === undefined || !canDeleteForEveryone(message.user_id, userId);
      })
    ) {
      setDeleteDialog(null);
      setStatus("You can only delete your own message for everyone.");
      return;
    }
    setDeleteDialog(null);
    setWorking(true);
    const results = await Promise.all(
      targetIds.map(async (messageId) => {
        try {
          const undoUntil = await deleteThreadMessage(messageId, scope);
          const message = messagesRef.current.find((item) => item.id === messageId);
          const threadId = message?.thread_id ?? activeThreadId;
          return threadId === null
            ? { deletion: null, failedId: messageId }
            : {
                deletion: { messageId, threadId, scope, undoUntil } satisfies PendingDeletion,
                failedId: null,
              };
        } catch {
          return { deletion: null, failedId: messageId };
        }
      }),
    );
    const created = results.flatMap((result) => (result.deletion === null ? [] : [result.deletion]));
    const failedIds = results.flatMap((result) => (result.failedId === null ? [] : [result.failedId]));
    setPendingDeletions((current) => [...current, ...created]);
    setMessages((current) => current.filter((message) => !targetIds.includes(message.id)));
    setSelectedMessageIds([]);
    await refreshWorkspace();
    setWorking(false);
    setStatus(
      failedIds.length === 0
        ? `${created.length} ${created.length === 1 ? "message" : "messages"} deleted. You have five seconds to undo.`
        : "Some messages could not be deleted.",
    );
  }

  async function undoDelete(item: PendingDeletion): Promise<void> {
    if (!canUndoWithinFiveSeconds(item.undoUntil)) {
      setPendingDeletions((current) => current.filter((entry) => entry.messageId !== item.messageId));
      setStatus("The five-second Undo window has ended.");
      return;
    }
    try {
      const restored = await undoThreadMessageDeletion(item.messageId, item.scope);
      setPendingDeletions((current) => current.filter((entry) => entry.messageId !== item.messageId));
      if (restored) {
        await refreshWorkspace();
        if (item.threadId === activeThreadId) {
          await refreshActiveThread();
        }
        setStatus("Message restored.");
      } else {
        setStatus("The five-second Undo window has ended.");
      }
    } catch {
      setStatus("Undo is no longer available for this message.");
    }
  }

  async function undoAllDeletions(): Promise<void> {
    await Promise.all(availableUndo.map((item) => undoDelete(item)));
  }

  async function savePin(messageId: string, scope: "me" | "everyone", pinned: boolean): Promise<void> {
    try {
      await setThreadMessagePin(messageId, scope, pinned);
      await refreshActiveThread();
      setPendingPin(null);
      setStatus(pinned ? "Message pinned." : "Message unpinned.");
    } catch {
      setStatus("Your pin change could not be saved.");
    }
  }

  function startEdit(message: RichMessage): void {
    setEditingMessage(message);
    setReplyingTo(null);
    setDraftText(message.body);
    setActionMessageId(null);
    requestAnimationFrame(() => {
      const composer = document.querySelector<HTMLInputElement>(".chat-composer-input");
      composer?.focus();
    });
  }

  function startForward(messageIds: Array<string>): void {
    setForwardThreadIds([]);
    setForwardDialog({ messageIds });
    setActionMessageId(null);
  }

  async function confirmForward(): Promise<void> {
    if (forwardDialog === null || forwardThreadIds.length === 0) {
      return;
    }
    const selected = messagesRef.current.filter((message) => forwardDialog.messageIds.includes(message.id));
    const profileById = new Map<string, MemberProfile>();
    for (const thread of snapshot?.threads ?? []) {
      profileById.set(thread.member.id, thread.member);
    }
    const targets = forwardThreadIds.flatMap((targetThreadId) =>
      selected.map((source) => ({ targetThreadId, source })),
    );
    setWorking(true);
    try {
      await Promise.all(targets.map(async ({ targetThreadId, source }) => {
        const supportedType = messageType(source.message_type);
        if (supportedType === null) {
          throw new Error("This message type cannot be forwarded.");
        }
        const senderName =
          source.user_id === userId
            ? snapshot?.profile.display_name ?? "You"
            : profileById.get(source.user_id)?.display_name ?? "CHATIAMU member";
        const newMessageId = crypto.randomUUID();
        await createThreadMessage({
          messageId: newMessageId,
          threadId: targetThreadId,
          body: source.body,
          messageType: supportedType,
          replyToMessageId: null,
          forwardedFromName: senderName,
          forwardedFromSentAt: source.created_at,
        });
        await Promise.all(
          source.attachments.map((attachment) =>
            forwardAttachment(attachment, targetThreadId, newMessageId),
          ),
        );
      }));
      setForwardDialog(null);
      setSelectedMessageIds([]);
      await refreshWorkspace();
      setStatus(`${targets.length} ${targets.length === 1 ? "message" : "messages"} forwarded.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Some messages could not be forwarded.");
      await refreshWorkspace();
    } finally {
      setWorking(false);
    }
  }

  async function applySearchResult(result: RichMessage): Promise<void> {
    await jumpToMessage(result.id);
    setMessageSearchOpen(false);
    setMessageSearch("");
  }


  function renderMessage(message: RichMessage): ReactElement {
    const isOutgoing = message.user_id === userId;
    const isSelected = selectedMessageIds.includes(message.id);
    const canEdit = isOutgoing && message.message_type === "text" && canEditWithin48Hours(message.created_at, clock);
    const senderName = isOutgoing ? "You" : activeThread?.member.display_name ?? "Member";
    return (
      <div
        id={`chat-message-${message.id}`}
        key={message.id}
        className={`message-row${isOutgoing ? " is-outgoing" : " is-incoming"}${isSelected ? " is-selected" : ""}${highlightedMessageId === message.id ? " is-highlighted" : ""}`}
        onPointerDown={(event) => { startLongPress(event, message.id); }}
        onPointerUp={stopLongPress}
        onPointerLeave={stopLongPress}
        onContextMenu={(event) => {
          event.preventDefault();
          setActionMessageId(message.id);
        }}
        onClick={() => {
          if (selectedMessageIds.length > 0) {
            toggleSelected(message.id);
          }
        }}
      >
        {selectedMessageIds.length > 0 ? (
          <Checkbox
            className="message-select-check"
            checked={isSelected}
            aria-label={`Select message from ${senderName}`}
            onCheckedChange={() => { toggleSelected(message.id); }}
            onClick={(event) => { event.stopPropagation(); }}
          />
        ) : null}
        <div className={`message-bubble${isOutgoing ? " message-outgoing" : " message-incoming"}`}>
          <div className="message-bubble-actions">
            <DropdownMenu
              open={actionMessageId === message.id}
              onOpenChange={(open) => { setActionMessageId(open ? message.id : null); }}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="message-more-button"
                  aria-label="Message actions"
                  title="Message actions"
                >
                  <MoreHorizontal aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align={isOutgoing ? "end" : "start"} className="message-action-menu">
                <DropdownMenuItem onSelect={() => { openReply(message); }}>
                  <MessageCircle aria-hidden="true" /> Reply
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { startForward([message.id]); }}>
                  <Forward aria-hidden="true" /> Forward
                </DropdownMenuItem>
                {canEdit ? (
                  <DropdownMenuItem onSelect={() => { startEdit(message); }}>
                    <Pencil aria-hidden="true" /> Edit message
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuItem onSelect={() => { setReactionMessageId(message.id); }}>
                  <Smile aria-hidden="true" /> React
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {message.isPinnedForEveryone ? (
                  <DropdownMenuItem onSelect={() => { setPendingPin({ messageId: message.id, pinned: false }); }}>
                    <Pin aria-hidden="true" /> Unpin for everyone
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => { setPendingPin({ messageId: message.id, pinned: true }); }}>
                    <Pin aria-hidden="true" /> Pin for everyone
                  </DropdownMenuItem>
                )}
                {message.isPinnedByMe ? (
                  <DropdownMenuItem onSelect={() => { void savePin(message.id, "me", false); }}>
                    <Pin aria-hidden="true" /> Unpin for me
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem onSelect={() => { void savePin(message.id, "me", true); }}>
                    <Pin aria-hidden="true" /> Pin for me
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setSelectedMessageIds([message.id]);
                    setActionMessageId(null);
                  }}
                >
                  <Check aria-hidden="true" /> Select message
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => { void copySelectedMessages([message.id]); }}>
                  <Copy aria-hidden="true" /> Copy text
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="message-delete-item"
                  onSelect={() => { setDeleteDialog({ messageIds: [message.id] }); }}
                >
                  <Trash2 aria-hidden="true" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {message.forwarded_from_name === null ? null : (
            <span className="message-forwarded-label">
              <Forward aria-hidden="true" /> Forwarded from {message.forwarded_from_name}
            </span>
          )}
          {message.reply_to_message_id === null ? null : (
            <Button
              variant="ghost"
              className="message-reply-preview"
              onClick={() => {
                if (message.replyPreview === null) {
                  setStatus("Original message unavailable.");
                } else if (message.reply_to_message_id !== null) {
                  void jumpToMessage(message.reply_to_message_id);
                }
              }}
              aria-label="Open replied-to message"
            >
              <span className="message-reply-author">
                {message.replyPreview?.userId === userId
                  ? "You"
                  : activeThread !== null && message.replyPreview?.userId === activeThread.member.id
                    ? activeThread.member.display_name
                    : "Original message"}
              </span>
              <span className="message-reply-copy">
                {message.replyPreview === null
                  ? "Original message unavailable"
                  : message.replyPreview.messageType === "text"
                    ? message.replyPreview.body
                    : signedMessageText({ ...message, message_type: message.replyPreview.messageType })}
              </span>
            </Button>
          )}
          {message.attachments.map((attachment) => renderAttachment(attachment))}
          {message.body.length > 0 ? <span className="message-body-text">{message.body}</span> : null}
          <span className="message-meta">
            {message.edited_at === null ? null : <span className="message-edited">Edited</span>}
            {messageClock(message.created_at)}
            {isOutgoing ? <MessageStatus status={message.delivery_status} /> : null}
          </span>
          {message.reactions.length > 0 ? (
            <div className="message-reactions" aria-label="Reactions">
              {message.reactions.map((reaction) => (
                <Button
                  key={reaction.emoji}
                  variant="ghost"
                  className={`message-reaction${reaction.reactedByMe ? " is-mine" : ""}`}
                  aria-label={`${reaction.emoji} reaction, ${reaction.count}`}
                  aria-pressed={reaction.reactedByMe}
                  onClick={() => { void toggleReaction(message, reaction.emoji); }}
                >
                  <span>{reaction.emoji}</span>
                  <span>{reaction.count}</span>
                </Button>
              ))}
            </div>
          ) : null}
          {reactionMessageId === message.id ? (
            <div className="message-reaction-picker" aria-label="Choose a reaction">
              {QUICK_REACTIONS.map((emoji) => (
                <Button
                  key={emoji}
                  variant="ghost"
                  size="icon"
                  aria-label={`React with ${emoji}`}
                  onClick={() => { void toggleReaction(message, emoji); }}
                >
                  {emoji}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close reactions"
                onClick={() => { setReactionMessageId(null); }}
              >
                <X aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  function renderPendingMessage(message: PendingSendMessage): ReactElement {
    const mediaLabel = message.messageType === "image"
      ? "Photo"
      : message.messageType === "video" ? "Video" : "Voice message";
    return (
      <div id={`pending-chat-message-${message.id}`} className="message-row is-outgoing is-pending-message" key={message.id}>
        <div className="message-bubble message-outgoing">
          {message.messageType === "text" ? (
            <span className="message-body-text">{message.body}</span>
          ) : (
            <>
              <span className="message-pending-media">{mediaLabel}</span>
              {message.body.length > 0 ? <span className="message-body-text">{message.body}</span> : null}
            </>
          )}
          <span className="message-meta">
            <MessageStatus status={message.status} />
            {messageClock(message.createdAt)}
          </span>
        </div>
      </div>
    );
  }

  function renderConversation(thread: ThreadSummary): ReactElement {
    const isPinned = thread.isPinned || pinnedConversationIds.includes(thread.id);
    const snippet = previewText(thread.lastMessage);
    return (
      <div
        key={thread.id}
        className={`conversation-row${activeThreadId === thread.id ? " is-selected" : ""}${thread.unread ? " is-unread" : ""}${isPinned ? " is-pinned" : ""}`}
      >
        <Button
          variant="ghost"
          className="conversation-open"
          aria-pressed={activeThreadId === thread.id}
          onClick={() => { onOpenThread(thread.id); }}
        >
          <MemberAvatar name={chatContactName(thread)} />
          <span className="conversation-copy">
            <span className="conversation-title">
              {chatContactName(thread)}
              {isPinned ? <Pin className="conversation-pin-indicator" aria-label="Pinned" /> : null}
              {thread.unread ? <span className="unread-dot" aria-label="Unread" /> : null}
            </span>
            <span className="conversation-preview">
              {thread.lastMessage?.user_id === userId ? "You: " : ""}
              {snippet}
            </span>
          </span>
          <span className="conversation-time">
            {thread.lastMessage === null
              ? "New"
              : messageClock(thread.lastMessage.created_at)}
          </span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className={`conversation-pin${isPinned ? " is-pinned" : ""}`}
          aria-label={isPinned ? `Unpin ${thread.member.display_name} chat` : `Pin ${thread.member.display_name} chat`}
          aria-pressed={isPinned}
          onClick={() => { void toggleConversationPin(thread); }}
        >
          <Pin aria-hidden="true" fill={isPinned ? "currentColor" : "none"} />
        </Button>
      </div>
    );
  }

  function renderMember(
    member: MemberProfile | IdentityMemberProfile,
    mode: "discover" | "incoming" | "outgoing",
  ): ReactElement {
    const isIdentityResult = "chatiamuId" in member;
    const memberKey = isIdentityResult ? member.chatiamuId : member.id;
    const memberName = isIdentityResult ? member.displayName : member.display_name;
    const memberUsername = member.username;
    const memberBio = member.bio;
    const isOutgoing = isIdentityResult ? member.isLiked : outgoingLikeIds.has(member.id);
    const isMatched = isIdentityResult ? member.isMatched : matchedIds.has(member.id);
    const existingThread = isIdentityResult
      ? undefined
      : orderedThreads.find((item) => item.member.id === member.id);
    const matchedThreadId = isIdentityResult ? member.matchThreadId : existingThread?.id ?? null;
    return (
      <div className="member-result-row" key={memberKey}>
        <MemberAvatar name={memberName} />
        <div className="member-result-copy">
          <strong>{memberName}</strong>
          <span>{memberUsername === null ? "Username private" : `@${memberUsername}`}</span>
          {memberBio.length > 0 ? <p>{memberBio}</p> : null}
        </div>
        {isMatched && matchedThreadId !== null ? (
          <Button variant="brand" size="sm" onClick={() => { onOpenThread(matchedThreadId); }}>
            Open chat
          </Button>
        ) : mode === "incoming" ? (
          <Button variant="brand" size="sm" disabled={working} onClick={() => { void handleLike(member); }}>
            Like back
          </Button>
        ) : mode === "outgoing" || isOutgoing ? (
          <span className="member-like-state">Liked</span>
        ) : isIdentityResult && !member.canLike ? (
          <span className="member-like-state">Not accepting likes</span>
        ) : (
          <Button variant="brand" size="sm" disabled={working} onClick={() => { void handleLike(member); }}>
            <Heart aria-hidden="true" /> Like
          </Button>
        )}
      </div>
    );
  }

  const archiveMessages = legacyPrivateMessages.toSorted((first, second) =>
    first.createdAt.localeCompare(second.createdAt),
  );
  const firstActiveDeletion = availableUndo[0];
  const canDeleteSelectedForEveryone =
    deleteDialog !== null &&
    deleteDialog.messageIds.length > 0 &&
    deleteDialog.messageIds.every((messageId) => {
      const message = messages.find((item) => item.id === messageId);
      return message !== undefined && canDeleteForEveryone(message.user_id, userId);
    });
  const secondsLeft =
    firstActiveDeletion === undefined
      ? 0
      : Math.max(0, Math.ceil((Date.parse(firstActiveDeletion.undoUntil) - clock) / 1000));
  const forwardableMessages = messages.filter(
    (message) => forwardDialog?.messageIds.includes(message.id) ?? false,
  );

  if (loading) {
    return (
      <section className="content-page inbox-page" aria-busy="true">
        <div className="chat-auth-loading" role="status">
          <LoaderCircle className="messaging-spinner" aria-hidden="true" />
          <span>Loading your conversations…</span>
        </div>
      </section>
    );
  }

  return (
    <section className="content-page inbox-page messaging-workspace" aria-label="Messages, likes, and visitors">
      <div className="inbox-layout">
        <div className={`conversation-column${activeThreadId !== null || archiveOpen ? " is-hidden-mobile" : ""}`}>
          <div className="inbox-overview">
            <InboxTabs
              current={activeTab}
              onChange={setActiveTab}
              incomingCount={incomingProfiles.length}
            />
            {activeTab === "chats" ? (
              <>
                <div className="inbox-search">
                  <Search aria-hidden="true" />
                  <Input
                    className="inbox-search-input"
                    value={inboxSearch}
                    onChange={(event) => { setInboxSearch(event.currentTarget.value); }}
                    placeholder="Search chats by name"
                    aria-label="Search chats by name"
                  />
                  {inboxSearch.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="inbox-search-clear"
                      aria-label="Clear search"
                      onClick={() => { setInboxSearch(""); }}
                    >
                      <X aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
                <div className="inbox-tabs messaging-unread-tabs" role="tablist" aria-label="Unread chats filter">
                  <Button
                    variant="ghost"
                    role="tab"
                    aria-selected={inboxFilter === "all"}
                    className={`inbox-tab${inboxFilter === "all" ? " is-active" : ""}`}
                    onClick={() => { setInboxFilter("all"); }}
                  >
                    All chats
                  </Button>
                  <Button
                    variant="ghost"
                    role="tab"
                    aria-selected={inboxFilter === "unread"}
                    className={`inbox-tab${inboxFilter === "unread" ? " is-active" : ""}`}
                    onClick={() => { setInboxFilter("unread"); }}
                  >
                    Unread
                  </Button>
                </div>
              </>
            ) : null}
          </div>

          {activeTab === "chats" ? (
            <>
              <div className="inbox-list-heading">
                <h2 id="messages-title">Messages</h2>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="inbox-filter-button"
                      title="Filter chats by last message" aria-label="Filter chats by last message">
                      <ListFilter aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="inbox-sort-menu">
                    <DropdownMenuItem onSelect={() => void changeSortOrder("newest")}>Newest messages first</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => void changeSortOrder("oldest")}>Oldest messages first</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {displayedThreads.length > 0 ? (
                <div className="conversation-list" aria-label="Matched conversations">
                  {displayedThreads.map((thread) => renderConversation(thread))}
                </div>
              ) : (
                <div className="conversation-empty" role="status">
                  <MessageCircle aria-hidden="true" />
                  <p>{orderedThreads.length === 0 ? "Your chats start with a match" : "No conversations found"}</p>
                  <span>
                    {orderedThreads.length === 0
                      ? "Discover members and like someone who catches your eye. A mutual like opens chat for both of you."
                      : "Try another name, or switch the unread filter."}
                  </span>
                  {orderedThreads.length === 0 ? (
                    <Button variant="brand" asChild><Link to="/search">Find people</Link></Button>
                  ) : null}
                </div>
              )}
              {legacyPrivateMessages.length > 0 ? (
                <section className="private-archive-teaser" aria-label="Private saved history">
                  <div>
                    <strong>Private saved history</strong>
                    <span>{legacyPrivateMessages.length} older {legacyPrivateMessages.length === 1 ? "message" : "messages"}</span>
                  </div>
                  <Button variant="ghost" onClick={() => { setArchiveOpen(true); }}>
                    View archive <ChevronRight aria-hidden="true" />
                  </Button>
                </section>
              ) : null}
            </>
          ) : null}

          {activeTab === "people" ? (
            <>
            {snapshot === null ? null : (
              <div className="member-identity-strip">
                <MemberAvatar name={snapshot.profile.display_name} small />
                <div className="member-identity-copy">
                  <strong>{snapshot.profile.display_name}</strong>
                  <span>@{snapshot.profile.username}</span>
                </div>
                <label className="discoverability-control">
                  <span>{profileDiscoverable ? "Visible" : "Hidden"}</span>
                  <Switch
                    checked={profileDiscoverable}
                    onCheckedChange={(checked) => void handleDiscoverabilityChange(checked)}
                    aria-label="Make your profile visible to members"
                  />
                </label>
                <Button
                  variant="ghost"
                  size="icon"
                  className="member-edit-button"
                  aria-label="Edit member profile"
                  title="Edit member profile"
                  onClick={() => { setProfileDialogOpen(true); }}
                >
                  <UserRound aria-hidden="true" />
                </Button>
              </div>
            )}
              {profileDiscoverable ? null : (
                <div className="member-discovery-notice">
                  <strong>Your profile is hidden</strong>
                  <span>Turn on “Visible” above so other members can find and like you.</span>
                </div>
              )}
              <div className="inbox-search member-search">
                <Search aria-hidden="true" />
                <Input
                  className="inbox-search-input"
                  value={memberSearch}
                  onChange={(event) => { setMemberSearch(event.currentTarget.value); }}
                  placeholder="Exact username or Chatiamu ID"
                  aria-label="Search members"
                />
                {memberSearch.length > 0 ? (
                  <Button variant="ghost" size="icon" aria-label="Clear member search" onClick={() => { setMemberSearch(""); }}>
                    <X aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
              <div className="member-results-list">
                {memberSearchLoading ? (
                  <div className="chat-sync-status" role="status">Looking for members…</div>
                ) : memberResults.length > 0 ? (
                  memberResults.map((member) => renderMember(member, "discover"))
                ) : (
                  <div className="conversation-empty" role="status">
                    <Search aria-hidden="true" />
                    <p>{memberSearch.trim().length < 3 ? "Search a complete identity" : "No user found"}</p>
                    <span>
                      {memberSearch.trim().length < 3
                        ? "Enter an exact username or Chatiamu ID."
                        : "Check the username or Chatiamu ID and try again."}
                    </span>
                  </div>
                )}
              </div>
            </>
          ) : null}

          {activeTab === "likes" ? (
            <>
              <div className="likes-filter-row">
                <div className="segmented-tabs messaging-like-tabs" role="tablist" aria-label="Likes filter">
                  {(["received", "matched", "sent"] satisfies Array<LikesFilter>).map((filter) => (
                    <Button key={filter} variant={likesFilter === filter ? "secondary" : "ghost"}
                      className="segment-tab" role="tab" aria-selected={likesFilter === filter}
                      onClick={() => { setLikesFilter(filter); }}>
                      {filter === "received" ? "Received" : filter === "matched" ? "Matched" : "Sent"}
                    </Button>
                  ))}
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="inbox-filter-button"
                      title="Sort likes by like time" aria-label="Sort likes by like time">
                      <ListFilter aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="inbox-sort-menu">
                    <DropdownMenuItem onSelect={() => { setLikesOrder("newest"); }}>Newest likes first</DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => { setLikesOrder("oldest"); }}>Oldest likes first</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {likeProfiles.length > 0 ? (
                <div className="likes-grid messaging-likes-grid">
                  {likeProfiles.map((member) => (
                    <LikeProfileCard key={member.id} member={member} view={likesFilter}
                      threadId={orderedThreads.find((thread) => thread.member.id === member.id)?.id ?? null}
                      alreadyLiked={outgoingLikeIds.has(member.id)} working={working}
                      onLike={() => { void handleLike(member); }} onOpenThread={onOpenThread} />
                  ))}
                </div>
              ) : (
                <div className="conversation-empty" role="status">
                  <Heart aria-hidden="true" />
                  <p>{likesFilter === "matched" ? "No mutual matches yet" : likesFilter === "received" ? "No likes yet" : "No sent likes yet"}</p>
                </div>
              )}
            </>
          ) : null}
          {activeTab === "visitors" ? (
            <ProfileVisitors userId={userId} darkMode={darkMode} onOpenThread={onOpenThread}
              onMutualMatch={onMutualMatch} filter={visitorsFilter} onFilterChange={setVisitorsFilter} />
          ) : null}
        </div>

        {activeThreadId === null && !archiveOpen ? (
          <div className="empty-chat">
            <MessageCircle aria-hidden="true" />
            <p>Choose a match or meet someone new to start a conversation.</p>
          </div>
        ) : archiveOpen ? (
          <section className="chat-panel private-archive-panel" aria-label="Private saved history">
            <header className="chat-header">
              <div className="chat-contact">
                <Button variant="ghost" size="icon" className="header-icon chat-back" aria-label="Back to messages" onClick={() => { setArchiveOpen(false); }}>
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <span className="chat-avatar archive-avatar"><UserRound aria-hidden="true" /></span>
                <div className="chat-contact-copy">
                  <h2>Private saved history</h2>
                  <p>Only visible to your account</p>
                </div>
              </div>
            </header>
            <div className="private-archive-note">
              These older messages were saved to your account before real member matches existed. No recipient was recorded, so they are kept private and read-only.
            </div>
            <div className="chat-transcript private-archive-transcript">
              {legacyLoading ? <div className="chat-sync-status">Loading private history…</div> : null}
              {archiveMessages.map((message) => (
                <div className="message-row is-outgoing" key={message.id}>
                  <div className="message-bubble message-outgoing">
                    <span className="message-body-text">{message.text}</span>
                    <span className="message-meta">{messageClock(message.createdAt)}</span>
                  </div>
                </div>
              ))}
              {archiveMessages.length === 0 && !legacyLoading ? <p className="empty-archive-copy">No private history to show.</p> : null}
            </div>
          </section>
        ) : activeThread === null ? (
          <section className="chat-panel" aria-label="Conversation unavailable">
            <header className="chat-header">
              <div className="chat-contact">
                <Button variant="ghost" size="icon" className="header-icon chat-back" aria-label="Back to messages" onClick={() => { onOpenThread(null); }}>
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <div className="chat-contact-copy"><h2>Conversation unavailable</h2><p>Only mutual matches can chat</p></div>
              </div>
            </header>
            <div className="empty-chat"><p>This conversation is not available to your account.</p></div>
          </section>
        ) : (
          <section className="chat-panel" aria-label={`Conversation with ${chatContactName(activeThread)}`}>
            <header className="chat-header">
              <div className="chat-contact">
                <Button variant="ghost" size="icon" className="header-icon chat-back" aria-label="Back to messages" onClick={() => { onOpenThread(null); }}>
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <Button variant="ghost" className="chat-contact-profile" aria-label="Open chat profile" onClick={() => {
                  setContactNameDraft(activeThread.customName ?? "");
                  setEditingContactName(false);
                  setContactNameError("");
                  setContactProfileOpen(true);
                }}>
                <MemberAvatar name={activeThread.member.display_name} />
                <div className="chat-contact-copy">
                  <h2>{chatContactName(activeThread)}</h2>
                  <p><span className="chat-presence-dot" />Matched on {messageDay(activeThread.matchedAt)}</p>
                </div>
                </Button>
              </div>
              <div className="chat-header-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  className="chat-header-action"
                  title={messageSearchOpen ? "Close message search" : "Search this conversation"}
                  aria-label={messageSearchOpen ? "Close message search" : "Search this conversation"}
                  onClick={() => {
                    setMessageSearchOpen((current) => !current);
                    setMessageSearch("");
                  }}
                >
                  {messageSearchOpen ? <X aria-hidden="true" /> : <Search aria-hidden="true" />}
                </Button>
              </div>
            </header>
            {messageSearchOpen ? (
              <div className="message-search-panel">
                <Input
                  value={messageSearch}
                  onChange={(event) => { setMessageSearch(event.currentTarget.value); }}
                  placeholder="Search messages"
                  aria-label="Search messages in this conversation"
                />
                <span className="message-search-count">
                  {messageSearchResults.length === 0 ? "0" : `${messageSearchIndex + 1} of ${messageSearchResults.length}`}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Previous search result"
                  disabled={messageSearchResults.length === 0}
                  onClick={() => {
                    setMessageSearchIndex((current) => (current - 1 + messageSearchResults.length) % messageSearchResults.length);
                  }}
                >
                  <ChevronLeft aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Next search result"
                  disabled={messageSearchResults.length === 0}
                  onClick={() => {
                    setMessageSearchIndex((current) => (current + 1) % messageSearchResults.length);
                  }}
                >
                  <ChevronRight aria-hidden="true" />
                </Button>
                {messageSearchResults[messageSearchIndex] === undefined ? null : (
                  <Button variant="ghost" onClick={() => {
                    const result = messageSearchResults[messageSearchIndex];
                    if (result !== undefined) {
                      void applySearchResult(result);
                    }
                  }}>
                    Open result
                  </Button>
                )}
              </div>
            ) : null}
            {activeSharedPin === null ? null : (
              <Button variant="ghost" className="shared-pin-banner" onClick={() => { void jumpToMessage(activeSharedPin.id); }}>
                <Pin aria-hidden="true" />
                <span><strong>Pinned for everyone</strong><small>{signedMessageText(activeSharedPin)}</small></span>
                <ChevronRight aria-hidden="true" />
              </Button>
            )}
            {selectedMessageIds.length > 0 ? (
              <div className="message-selection-toolbar" role="toolbar" aria-label="Selected message actions">
                <span>{selectedMessageIds.length} selected</span>
                <Button variant="ghost" size="icon" aria-label="Copy selected messages" title="Copy" onClick={() => { void copySelectedMessages(selectedMessageIds); }}>
                  <Copy aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Forward selected messages" title="Forward" onClick={() => { startForward(selectedMessageIds); }}>
                  <Forward aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Delete selected messages" title="Delete" onClick={() => { setDeleteDialog({ messageIds: selectedMessageIds }); }}>
                  <Trash2 aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="Cancel selection" title="Cancel selection" onClick={() => { setSelectedMessageIds([]); }}>
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : null}
            <div
              className="chat-transcript"
              aria-live="polite"
              ref={transcriptRef}
              onScroll={(event) => {
                const remaining =
                  event.currentTarget.scrollHeight -
                  event.currentTarget.scrollTop -
                  event.currentTarget.clientHeight;
                shouldStickToLatestRef.current = remaining < 120;
                if (event.currentTarget.scrollTop < 55) {
                  void loadOlderMessages();
                }
              }}
            >
              {loadingOlder ? <div className="older-messages-loading" role="status">Loading earlier messages…</div> : null}
              {messagesLoading ? <div className="chat-sync-status" role="status">Loading messages…</div> : null}
              {messages.length === 0 && pendingSendMessages.length === 0 && !messagesLoading ? (
                <div className="empty-thread-state">
                  <MessageCircle aria-hidden="true" />
                  <p>Your match is here. Start with a hello.</p>
                </div>
              ) : null}
              {messages.filter((message) => !pendingMessageIds.has(message.id)).map((message, index) => {
                const previous = messages[index - 1];
                return (
                  <div className="message-group" key={message.id}>
                    {previous === undefined || messageDay(previous.created_at) !== messageDay(message.created_at) ? (
                      <p className="chat-date"><span>{messageDay(message.created_at)}</span></p>
                    ) : null}
                    {renderMessage(message)}
                  </div>
                );
              })}
              {pendingSendMessages.map((message) => renderPendingMessage(message))}
            </div>
            <form className="chat-composer messaging-composer" onSubmit={(event) => { void sendTextMessage(event); }}>
              {replyingTo !== null || editingMessage !== null ? (
                  <div className="composer-context-preview">
                  <div>
                    <strong>{editingMessage === null ? `Replying to ${replyingTo?.user_id === userId ? "yourself" : activeThread.member.display_name}` : "Editing message"}</strong>
                    <span>{editingMessage?.body ?? (replyingTo === null ? "" : signedMessageText(replyingTo))}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={editingMessage === null ? "Cancel reply" : "Cancel edit"}
                    onClick={() => {
                      setReplyingTo(null);
                      setEditingMessage(null);
                      setDraftText("");
                    }}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
              <div className="composer-row">
                <input
                  ref={fileInputRef}
                  className="chat-file-input"
                  type="file"
                  accept="image/*,video/*,audio/*"
                  aria-label="Choose an image, video, or audio attachment"
                  onChange={handleFileChange}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  className="chat-tool-button"
                  title="Attach image, video, or audio"
                  aria-label="Attach image, video, or audio"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip aria-hidden="true" />
                </Button>
                <div className="chat-input-wrap">
                  <Input
                    className="chat-composer-input"
                    type="text"
                    value={draftText}
                    onChange={(event) => { setDraftText(event.currentTarget.value); }}
                    placeholder={editingMessage === null ? "Message" : "Edit message"}
                    aria-label="Write a message"
                    maxLength={4000}
                    onFocus={() => {
                      const transcript = transcriptRef.current;
                      if (transcript !== null && transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 120) {
                        transcript.scrollTop = transcript.scrollHeight;
                      }
                    }}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  className={`chat-tool-button voice-record-button${isRecording ? " is-recording" : ""}`}
                  title={isRecording ? "Stop recording" : "Record voice message"}
                  aria-label={isRecording ? "Stop recording" : "Record voice message"}
                  onClick={() => {
                    if (isRecording) {
                      stopVoiceRecording();
                    } else {
                      void startVoiceRecording();
                    }
                  }}
                >
                  {isRecording ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
                </Button>
                <Button
                  variant="brand"
                  size="icon"
                  className="chat-send-button"
                  type="submit"
                  title={editingMessage === null ? "Send message" : "Save edit"}
                  aria-label={editingMessage === null ? "Send message" : "Save edit"}
                  disabled={isSending || (draftText.trim().length === 0 && editingMessage === null)}
                >
                  {isSending ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : <Send aria-hidden="true" />}
                </Button>
              </div>
            </form>
          </section>
        )}
      </div>

      {availableUndo.length > 0 ? (
        <div className="message-undo-toast" role="status">
          <span>{availableUndo.length === 1 ? "Message deleted" : `${availableUndo.length} messages deleted`} · {secondsLeft}s</span>
          <Button variant="ghost" onClick={() => { void undoAllDeletions(); }}>
            <Undo2 aria-hidden="true" /> Undo
          </Button>
        </div>
      ) : null}
      {status.length > 0 ? (
        <div className="messaging-status" role="status">
          <span>{status}</span>
          <Button variant="ghost" size="icon" aria-label="Dismiss message" onClick={() => { setStatus(""); }}>
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <Dialog open={contactProfileOpen && activeThread !== null} onOpenChange={setContactProfileOpen}>
        <DialogContent className="messaging-dialog">
          {activeThread === null ? null : <>
            <DialogHeader>
              <DialogTitle>{chatContactName(activeThread)}</DialogTitle>
              <DialogDescription>@{activeThread.member.username}</DialogDescription>
            </DialogHeader>
            <MemberAvatar name={activeThread.member.display_name} />
            {activeThread.customName === null ? null : <p className="text-muted-foreground">{activeThread.member.display_name}</p>}
            {activeThread.member.bio.length > 0 ? <p>{activeThread.member.bio}</p> : null}
            {activeThread.canCustomizeName ? (
              editingContactName ? <form className="grid gap-3" onSubmit={(event) => {
                event.preventDefault();
                if (savingContactName) { return; }
                setSavingContactName(true);
                setContactNameError("");
                void saveChatName({ data: { threadId: activeThread.id, name: contactNameDraft } })
                  .then(() => {
                    setSnapshot((current) => current === null ? current : {
                      ...current,
                      threads: current.threads.map((thread) => thread.id === activeThread.id ? { ...thread, customName: contactNameDraft.trim() || null } : thread),
                    });
                    setEditingContactName(false);
                    return null;
                  })
                  .catch(() => { setContactNameError("Your custom name could not be saved. Please try again."); })
                  .finally(() => { setSavingContactName(false); });
              }}>
                <label htmlFor="chat-custom-name" className="text-sm font-semibold">Customise name</label>
                <Input id="chat-custom-name" value={contactNameDraft} maxLength={80} placeholder={activeThread.member.display_name} onChange={(event) => { setContactNameDraft(event.currentTarget.value); }} />
                <p className="text-sm text-muted-foreground">Only you see this name. Leave it empty to use their profile name.</p>
                {contactNameError.length > 0 ? <p role="alert" className="text-sm text-destructive">{contactNameError}</p> : null}
                <DialogFooter>
                  <Button type="button" variant="ghost" disabled={savingContactName} onClick={() => { setEditingContactName(false); }}>Cancel</Button>
                  <Button type="submit" variant="brand" disabled={savingContactName}>{savingContactName ? "Saving…" : "Save name"}</Button>
                </DialogFooter>
              </form> : <Button variant="outline" onClick={() => { setContactNameDraft(activeThread.customName ?? ""); setEditingContactName(true); }}><Pencil aria-hidden="true" />Customise name</Button>
            ) : null}
          </>}
        </DialogContent>
      </Dialog>

      <Dialog open={profileDialogOpen} onOpenChange={setProfileDialogOpen}>
        <DialogContent className="messaging-dialog">
          <DialogHeader>
            <DialogTitle>Member profile</DialogTitle>
            <DialogDescription>Only the details you choose to share appear to discoverable members.</DialogDescription>
          </DialogHeader>
          <form className="member-profile-form" onSubmit={(event) => { void handleProfileSave(event); }}>
            <label htmlFor="member-display-name">Display name</label>
            <Input id="member-display-name" value={profileName} maxLength={64} onChange={(event) => { setProfileName(event.currentTarget.value); }} />
            <UsernameField
              id="member-username"
              label="Username"
              value={profileUsername}
              currentUsername={snapshot?.profile.username ?? ""}
              disabled={working}
              onChange={setProfileUsername}
            />
            <label htmlFor="member-bio">About you</label>
            <Input id="member-bio" value={profileBio} maxLength={180} onChange={(event) => { setProfileBio(event.currentTarget.value); }} />
            <div className="member-profile-visibility">
              <div><strong>Visible to members</strong><span>Others can find and like your profile.</span></div>
              <Switch checked={profileDiscoverable} onCheckedChange={setProfileDiscoverable} aria-label="Profile visible to members" />
            </div>
            <DialogFooter>
              <Button variant="ghost" type="button" onClick={() => { setProfileDialogOpen(false); }}>Cancel</Button>
              <Button variant="brand" type="submit" disabled={working}>Save profile</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialog !== null} onOpenChange={(open) => { if (open) { return; } setDeleteDialog(null); }}>
        <DialogContent className="messaging-dialog">
          <DialogHeader>
            <DialogTitle>Delete {deleteDialog?.messageIds.length === 1 ? "message" : "messages"}?</DialogTitle>
            <DialogDescription>
              You’ll have five seconds to undo. {canDeleteSelectedForEveryone
                ? "Deleting for everyone removes your sent message from both accounts."
                : "Another member’s message can only be removed from your view."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="delete-dialog-actions">
            <Button variant="ghost" onClick={() => { setDeleteDialog(null); }}>Cancel</Button>
            <Button variant="outline" onClick={() => { void confirmDelete("me"); }} disabled={working}>Delete for me</Button>
            {canDeleteSelectedForEveryone ? (
              <Button variant="destructive" onClick={() => { void confirmDelete("everyone"); }} disabled={working}>
                Delete for everyone
              </Button>
            ) : null}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={forwardDialog !== null} onOpenChange={(open) => { if (open) { return; } setForwardDialog(null); }}>
        <DialogContent className="messaging-dialog forward-dialog">
          <DialogHeader>
            <DialogTitle>Forward messages</DialogTitle>
            <DialogDescription>Choose one or more matched conversations. Each forwarded message is an independent copy.</DialogDescription>
          </DialogHeader>
          <div className="forward-recipient-list">
            {(snapshot?.threads ?? []).filter((thread) => thread.id !== activeThreadId).map((thread) => (
              <label className="forward-recipient" key={thread.id}>
                <Checkbox
                  checked={forwardThreadIds.includes(thread.id)}
                  onCheckedChange={(checked) => {
                    setForwardThreadIds((current) =>
                      checked === true
                        ? [...current, thread.id]
                        : current.filter((id) => id !== thread.id),
                    );
                  }}
                  aria-label={`Forward to ${thread.member.display_name}`}
                />
                <MemberAvatar name={thread.member.display_name} small />
                <span>{thread.member.display_name}</span>
              </label>
            ))}
            {(snapshot?.threads ?? []).filter((thread) => thread.id !== activeThreadId).length === 0 ? (
              <p className="empty-forward-copy">You need another mutual match before forwarding.</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setForwardDialog(null); }}>Cancel</Button>
            <Button variant="brand" onClick={() => { void confirmForward(); }} disabled={working || forwardThreadIds.length === 0 || forwardableMessages.length === 0}>
              <Forward aria-hidden="true" /> Forward
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={pendingPin !== null} onOpenChange={(open) => { if (open) { return; } setPendingPin(null); }}>
        <DialogContent className="messaging-dialog">
          <DialogHeader>
            <DialogTitle>{pendingPin?.pinned === true ? "Pin for everyone?" : "Unpin for everyone?"}</DialogTitle>
            <DialogDescription>
              {pendingPin?.pinned === true
                ? "Both of you will see this message at the top of the conversation."
                : "This removes the shared pin for both of you."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" onClick={() => { setPendingPin(null); }}>Cancel</Button>
            <Button
              variant="brand"
              onClick={() => {
                if (pendingPin !== null) {
                  void savePin(pendingPin.messageId, "everyone", pendingPin.pinned);
                }
              }}
            >
              {pendingPin?.pinned === true ? "Pin for everyone" : "Unpin for everyone"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}