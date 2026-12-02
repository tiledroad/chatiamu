import { useEffect, useRef, useState } from "react";
import type { SyntheticEvent } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  CheckCheck,
  ChevronRight,
  Compass,
  Crown,
  Heart,
  ListFilter,
  MapPin,
  Mic,
  MessageCircle,
  Pin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  UserRound,
  Video,
  X,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ChatAuthGate } from "@/components/ChatAuthGate";
import { ChatiamuMark } from "@/components/ChatiamuMark";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  compareConversationOrder,
  ensureChatConversation,
  loadChatData,
  saveChatMessage,
  saveChatPin,
  saveChatSortOrder,
} from "@/lib/chat-data";
import type { SavedConversation, SavedMessage } from "@/lib/chat-data";
import { supabase } from "@/integrations/supabase/client";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import ashaPortrait from "@/assets/likes-profile-2.jpg";
import mayaPortrait from "@/assets/likes-profile-1.jpg";
import renPortrait from "@/assets/featured-profile.jpg";

type TabKey = "meet" | "discover" | "likes" | "messages" | "me";
type LikesView = "received" | "sent" | "visitors";
type ConversationSortOrder = "newest" | "oldest";

const routeByTab: Record<TabKey, "/" | "/discover" | "/likes" | "/messages" | "/profile"> = {
  meet: "/",
  discover: "/discover",
  likes: "/likes",
  messages: "/messages",
  me: "/profile",
};

type Profile = {
  id: string;
  name: string;
  age: number;
  photo: string;
  location: string;
  occupation: string;
  tags: Array<string>;
  bio: string;
};

type ChatAccount = {
  id: string;
  email: string | null;
};

type Conversation = {
  id: string;
  name: string;
  photo: string;
  preview: string;
  time: string;
  unread: boolean;
};

type DecisionHistory = {
  profileIndex: number;
  profileId: string;
  addedLike: boolean;
};

function accountFromSession(session: Session | null): ChatAccount | null {
  if (session === null) {
    return null;
  }
  return { id: session.user.id, email: session.user.email ?? null };
}

const firstProfile: Profile = {
  id: "ren",
  name: "Ren",
  age: 31,
  photo: renPortrait,
  location: "4 km away · Central",
  occupation: "Product designer",
  tags: ["Night markets", "Photography", "Long walks"],
  bio: "I collect tiny neighborhood discoveries and always order one more dish for the table.",
};

const profiles: Array<Profile> = [
  firstProfile,
  {
    id: "maya",
    name: "Maya",
    age: 29,
    photo: mayaPortrait,
    location: "6 km away · Arts district",
    occupation: "Gallery coordinator",
    tags: ["Art museums", "Sunday coffee", "Live music"],
    bio: "Most weekends you can find me wandering through a gallery or trying a new bakery.",
  },
  {
    id: "asha",
    name: "Asha",
    age: 30,
    photo: ashaPortrait,
    location: "8 km away · Riverside",
    occupation: "Community architect",
    tags: ["Green spaces", "Good books", "Street food"],
    bio: "Here for thoughtful conversations, city walks, and the kind of food you share.",
  },
];

const conversations: Array<Conversation> = [
  {
    id: "ren",
    name: "Ren",
    photo: renPortrait,
    preview: "It’s nice to meet you.",
    time: "Now",
    unread: false,
  },
  {
    id: "maya",
    name: "Maya",
    photo: mayaPortrait,
    preview: "I found a new little gallery you might like.",
    time: "12m",
    unread: true,
  },
  {
    id: "asha",
    name: "Asha",
    photo: ashaPortrait,
    preview: "That riverside walk sounds perfect.",
    time: "Yesterday",
    unread: false,
  },
];

export const Route = createFileRoute("/_app")({
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const currentPathname = useRouterState({ select: (state) => state.location.pathname });
  const currentSearch = useRouterState({ select: (state) => state.location.searchStr });
  const requestedConversationId = new URLSearchParams(currentSearch).get("chat");
  const activeTab: TabKey =
    currentPathname === "/discover"
      ? "discover"
      : currentPathname === "/likes"
        ? "likes"
        : currentPathname === "/messages"
          ? "messages"
          : currentPathname === "/profile" || currentPathname === "/premium"
            ? "me"
            : "meet";
  const premiumOpen = currentPathname === "/premium";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [maximumAge, setMaximumAge] = useState(38);
  const [distance, setDistance] = useState(40);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [expandSearch, setExpandSearch] = useState(true);
  const [profileIndex, setProfileIndex] = useState(0);
  const [profileDetailsOpen, setProfileDetailsOpen] = useState(false);
  const [likesView, setLikesView] = useState<LikesView>("received");
  const [likedIds, setLikedIds] = useState<Array<string>>([]);
  const [lastDecision, setLastDecision] = useState<DecisionHistory | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [pinnedConversationIds, setPinnedConversationIds] = useState<Array<string>>([]);
  const [savedConversations, setSavedConversations] = useState<Array<SavedConversation>>([]);
  const [conversationSortOrder, setConversationSortOrder] =
    useState<ConversationSortOrder>("newest");
  const [messageDraft, setMessageDraft] = useState("");
  const [sentMessages, setSentMessages] = useState<Array<SavedMessage>>([]);
  const [chatAccount, setChatAccount] = useState<ChatAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [chatDataLoading, setChatDataLoading] = useState(false);
  const [messageSaving, setMessageSaving] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [darkMode, setDarkMode] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    return () => {
      if (profilePhoto.length > 0) {
        URL.revokeObjectURL(profilePhoto);
      }
    };
  }, [profilePhoto]);

  useEffect(() => {
    const isKnownConversation =
      requestedConversationId !== null &&
      conversations.some((conversation) => conversation.id === requestedConversationId);
    setActiveConversationId(
      currentPathname === "/messages" && isKnownConversation ? requestedConversationId : null,
    );
  }, [currentPathname, requestedConversationId]);

  useEffect(() => {
    let active = true;
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextAccount = accountFromSession(session);
      setChatAccount(nextAccount);
      setAuthReady(true);
      if (nextAccount === null) {
        setActiveConversationId(null);
      }
    });

    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (active) {
        setChatAccount(accountFromSession(sessionData.session));
        setAuthReady(true);
      }
      return null;
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const chatAccountId = chatAccount?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    if (chatAccountId === null) {
      setSavedConversations([]);
      setPinnedConversationIds([]);
      setConversationSortOrder("newest");
      setSentMessages([]);
      setChatDataLoading(false);
    } else {
      setChatDataLoading(true);
      void loadChatData()
        .then((snapshot) => {
          if (!cancelled) {
            setSavedConversations(snapshot.conversations);
            setPinnedConversationIds(
              snapshot.conversations
                .filter((conversation) => conversation.isPinned)
                .map((conversation) => conversation.id),
            );
            setConversationSortOrder(snapshot.sortOrder);
            setSentMessages(snapshot.messages);
            setNotice("");
          }
          return null;
        })
        .catch(() => {
          if (!cancelled) {
            setNotice("Your saved chats could not be loaded. Please try again.");
          }
        })
        .finally(() => {
          if (!cancelled) {
            setChatDataLoading(false);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [chatAccountId]);

  useEffect(() => {
    let cancelled = false;
    if (chatDataLoading || chatAccountId === null || activeConversationId === null) {
      return () => {
        cancelled = true;
      };
    }

    if (chatAccountId !== null && activeConversationId !== null) {
      void ensureChatConversation(activeConversationId)
        .then(() => {
          if (!cancelled) {
            setSavedConversations((current) => {
              if (current.some((conversation) => conversation.id === activeConversationId)) {
                return current;
              }
              return [
                {
                  id: activeConversationId,
                  isPinned: pinnedConversationIds.includes(activeConversationId),
                  lastMessageAt: new Date().toISOString(),
                },
                ...current,
              ];
            });
          }
          return null;
        })
        .catch(() => {
          if (!cancelled) {
            setNotice("Your conversation could not be saved. Please try again.");
          }
        });
    }
    return () => {
      cancelled = true;
    };
  }, [activeConversationId, chatAccountId, chatDataLoading, pinnedConversationIds]);

  useEffect(() => {
    const visualViewport = window.visualViewport;
    const syncChatViewport = () => {
      if (!window.matchMedia("(max-width: 959px)").matches) {
        return;
      }
      document.documentElement.style.setProperty(
        "--chat-viewport-height",
        `${visualViewport?.height ?? window.innerHeight}px`,
      );
      if (window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
      const chatInputFocused = document.activeElement?.matches(".chat-composer-input") ?? false;
      if (chatInputFocused) {
        requestAnimationFrame(() => {
          const transcript = document.querySelector<HTMLElement>(".chat-transcript");
          if (transcript !== null) {
            transcript.scrollTop = transcript.scrollHeight;
          }
        });
      }
    };

    if (activeConversationId !== null) {
      syncChatViewport();
      visualViewport?.addEventListener("resize", syncChatViewport);
      visualViewport?.addEventListener("scroll", syncChatViewport);
      window.addEventListener("resize", syncChatViewport);
    }

    return () => {
      if (activeConversationId !== null) {
        visualViewport?.removeEventListener("resize", syncChatViewport);
        visualViewport?.removeEventListener("scroll", syncChatViewport);
        window.removeEventListener("resize", syncChatViewport);
      }
      document.documentElement.style.removeProperty("--chat-viewport-height");
    };
  }, [activeConversationId]);

  const activeProfile = profiles[profileIndex] ?? firstProfile;
  const incomingProfiles = profiles.filter((profile) => profile.id !== firstProfile.id);
  const visibleLikes =
    likesView === "sent"
      ? profiles.filter((profile) => likedIds.includes(profile.id))
      : incomingProfiles;
  const activeConversation =
    conversations.find((conversation) => conversation.id === activeConversationId) ?? null;

  function navigateToTab(tab: TabKey): void {
    if (currentPathname !== routeByTab[tab]) {
      void navigate({ to: routeByTab[tab] });
    }
  }

  function clearNavigationState(): void {
    setFiltersOpen(false);
    setNotice("");
  }

  function openFilters(): void {
    const wasOnMeet = activeTab === "meet";
    navigateToTab("meet");
    setFiltersOpen(wasOnMeet ? !filtersOpen : true);
    setNotice("");
  }

  function decideOnProfile(liked: boolean, special: boolean = false): void {
    const alreadyLiked = likedIds.includes(activeProfile.id);
    if (liked) {
      setLikedIds((current) =>
        current.includes(activeProfile.id) ? current : [...current, activeProfile.id],
      );
      setNotice(`${special ? "Special like" : "Like"} sent to ${activeProfile.name}.`);
    } else {
      setNotice(`You passed on ${activeProfile.name}.`);
    }
    setLastDecision({
      profileIndex,
      profileId: activeProfile.id,
      addedLike: liked && !alreadyLiked,
    });
    setProfileIndex((current) => (current + 1) % profiles.length);
    setProfileDetailsOpen(false);
  }

  function undoDecision(): void {
    if (lastDecision === null) {
      setNotice("There is nothing to undo yet.");
      return;
    }
    setProfileIndex(lastDecision.profileIndex);
    if (lastDecision.addedLike) {
      setLikedIds((current) => current.filter((profileId) => profileId !== lastDecision.profileId));
    }
    setLastDecision(null);
    setProfileDetailsOpen(false);
    const previousProfile = profiles[lastDecision.profileIndex] ?? firstProfile;
    setNotice(`Back to ${previousProfile.name}.`);
  }

  function saveFilters(): void {
    setFiltersOpen(false);
    setNotice("Preferences updated for this visit.");
  }

  function openConversation(conversationId: string): void {
    setActiveConversationId(conversationId);
    void navigate({ to: "/messages", search: { chat: conversationId } });
    setNotice("");
  }

  async function togglePinnedConversation(conversationId: string): Promise<void> {
    if (chatAccountId === null) {
      return;
    }
    const wasPinned = pinnedConversationIds.includes(conversationId);
    const previousPinnedIds = pinnedConversationIds;
    const nextPinnedIds = wasPinned
      ? pinnedConversationIds.filter((pinnedId) => pinnedId !== conversationId)
      : [...pinnedConversationIds, conversationId];
    setPinnedConversationIds(nextPinnedIds);

    try {
      await saveChatPin(conversationId, !wasPinned);
      setSavedConversations((current) => {
        const existing = current.find((conversation) => conversation.id === conversationId);
        if (existing !== undefined) {
          return current.map((conversation) =>
            conversation.id === conversationId
              ? { ...conversation, isPinned: !wasPinned }
              : conversation,
          );
        }
        return [
          {
            id: conversationId,
            isPinned: !wasPinned,
            lastMessageAt: new Date().toISOString(),
          },
          ...current,
        ];
      });
    } catch {
      setPinnedConversationIds(previousPinnedIds);
      setNotice("Your pin change could not be saved. Please try again.");
    }
  }

  async function changeConversationSortOrder(sortOrder: ConversationSortOrder): Promise<void> {
    const previousOrder = conversationSortOrder;
    setConversationSortOrder(sortOrder);
    if (chatAccountId === null) {
      return;
    }

    try {
      await saveChatSortOrder(sortOrder);
    } catch {
      setConversationSortOrder(previousOrder);
      setNotice("Your chat order could not be saved. Please try again.");
    }
  }

  function openPremium(): void {
    setFiltersOpen(false);
    if (currentPathname !== "/premium") {
      void navigate({ to: "/premium" });
    }
    setNotice("");
  }

  function selectProfile(profileId: string): void {
    const selectedIndex = profiles.findIndex((profile) => profile.id === profileId);
    if (selectedIndex >= 0) {
      setProfileIndex(selectedIndex);
      setProfileDetailsOpen(false);
      changeTab("meet");
      setNotice("");
    }
  }

  async function sendMessage(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const text = messageDraft.trim();
    if (text.length === 0 || activeConversationId === null || chatAccountId === null) {
      return;
    }
    setMessageSaving(true);
    try {
      const savedMessage = await saveChatMessage(activeConversationId, text);
      setSentMessages((current) => [...current, savedMessage]);
      setSavedConversations((current) => {
        const existing = current.find((conversation) => conversation.id === activeConversationId);
        if (existing !== undefined) {
          return current.map((conversation) =>
            conversation.id === activeConversationId
              ? { ...conversation, lastMessageAt: savedMessage.createdAt }
              : conversation,
          );
        }
        return [
          {
            id: activeConversationId,
            isPinned: pinnedConversationIds.includes(activeConversationId),
            lastMessageAt: savedMessage.createdAt,
          },
          ...current,
        ];
      });
      setMessageDraft("");
      setNotice("");
    } catch {
      setNotice("Your message could not be saved. Please try again.");
    } finally {
      setMessageSaving(false);
    }
  }

  async function signOut(): Promise<void> {
    try {
      const { error } = await supabase.auth.signOut();
      if (error !== null) {
        setNotice("You could not be signed out right now. Please try again.");
        return;
      }
      setNotice("You’ve signed out. Your saved chats will be here when you return.");
    } catch {
      setNotice("You could not be signed out right now. Please try again.");
    }
  }

  function saveProfile(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    setNotice("Profile updated for this visit.");
  }

  function changeProfilePhoto(event: SyntheticEvent<HTMLInputElement>): void {
    const imageFile = event.currentTarget.files?.item(0);
    if (imageFile === null || imageFile === undefined) {
      return;
    }
    setProfilePhoto(URL.createObjectURL(imageFile));
    event.currentTarget.value = "";
  }

  function changeTab(tab: TabKey): void {
    clearNavigationState();
    navigateToTab(tab);
  }

  return (
    <div className={`chatiamu-shell${darkMode ? " dark" : ""}`}>
      <SiteHeader onFilters={openFilters} onBoost={openPremium} />
      <main className="main-view">
        <p className={`app-notice${notice.length > 0 ? " is-visible" : ""}`} role="status">
          {notice}
        </p>
        {activeTab === "meet" ? (
          <>
            {filtersOpen ? (
              <FiltersPanel
                maximumAge={maximumAge}
                distance={distance}
                verifiedOnly={verifiedOnly}
                expandSearch={expandSearch}
                onAgeChange={setMaximumAge}
                onDistanceChange={setDistance}
                onVerifiedChange={setVerifiedOnly}
                onExpandChange={setExpandSearch}
                onClose={() => {
                  setFiltersOpen(false);
                }}
                onSave={saveFilters}
              />
            ) : null}
            <MeetScreen
              profile={activeProfile}
              suggestions={incomingProfiles}
              detailsOpen={profileDetailsOpen}
              onDecision={decideOnProfile}
              onUndo={undoDecision}
              onToggleDetails={() => {
                setProfileDetailsOpen((current) => !current);
              }}
              onFilters={openFilters}
              onMessage={openConversation}
            />
          </>
        ) : null}
        {activeTab === "discover" ? (
          <ExploreScreen profiles={profiles} onSelect={selectProfile} />
        ) : null}
        {activeTab === "likes" ? (
          <LikesScreen
            view={likesView}
            profiles={visibleLikes}
            onChangeView={setLikesView}
            onMessage={openConversation}
          />
        ) : null}
        {activeTab === "messages" ? (
          authReady ? (
            chatAccount === null ? (
              <ChatAuthGate />
            ) : (
              <InboxScreen
                activeConversation={activeConversation}
                activeConversationId={activeConversationId}
                newLikes={incomingProfiles}
                pinnedConversationIds={pinnedConversationIds}
                savedConversations={savedConversations}
                sortOrder={conversationSortOrder}
                sentMessages={sentMessages}
                messageDraft={messageDraft}
                chatDataLoading={chatDataLoading}
                messageSaving={messageSaving}
                onOpenLikes={() => {
                  setLikesView("received");
                  changeTab("likes");
                }}
                onOpen={openConversation}
                onTogglePin={(conversationId) => {
                  void togglePinnedConversation(conversationId);
                }}
                onSortOrderChange={(sortOrder) => {
                  void changeConversationSortOrder(sortOrder);
                }}
                onBack={() => {
                  setActiveConversationId(null);
                  void navigate({ to: "/messages", search: {}, replace: true });
                }}
                onDraftChange={setMessageDraft}
                onSend={(event) => {
                  void sendMessage(event);
                }}
              />
            )
          ) : (
            <div className="chat-auth-loading" role="status">
              <ChatiamuMark animated className="chat-auth-loading-mark" />
              <span>Checking your account…</span>
            </div>
          )
        ) : null}
        {activeTab === "me" ? (
          premiumOpen ? (
            <PremiumScreen
              onBack={() => {
                changeTab("me");
              }}
            />
          ) : (
            <ProfileScreen
              profileName={profileName}
              profileBio={profileBio}
              profilePhoto={profilePhoto}
              chatAccount={chatAccount}
              darkMode={darkMode}
              onDarkModeChange={setDarkMode}
              onNameChange={setProfileName}
              onBioChange={setProfileBio}
              onProfilePhotoChange={changeProfilePhoto}
              onSave={saveProfile}
              onPremium={() => {
                openPremium();
              }}
              onSignInToSync={() => {
                changeTab("messages");
              }}
              onSignOut={() => {
                void signOut();
              }}
              onFilters={openFilters}
              onLikes={() => {
                changeTab("likes");
              }}
              onNotice={setNotice}
            />
          )
        ) : null}
      </main>
      <BottomNavigation
        activeTab={activeTab}
        onChange={clearNavigationState}
        profileName={profileName}
        profilePhoto={profilePhoto}
      />
      <Outlet />
    </div>
  );
}

type SiteHeaderProps = {
  onFilters: () => void;
  onBoost: () => void;
};

function SiteHeader({ onFilters, onBoost }: SiteHeaderProps) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-lockup" aria-label="CHATIAMU">
          <ChatiamuMark className="brand-mark" />
          <span className="brand-wordmark">CHATIAMU</span>
          <span className="brand-tagline">Discover. Connect. Belong.</span>
        </div>
        <div className="header-actions">
          <Button
            variant="ghost"
            size="icon"
            className="header-icon header-boost"
            title="CHATIAMU Premium"
            aria-label="CHATIAMU Premium"
            onClick={onBoost}
          >
            <Zap />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="header-icon"
            title="Discovery filters"
            aria-label="Discovery filters"
            onClick={onFilters}
          >
            <SlidersHorizontal />
          </Button>
        </div>
      </div>
    </header>
  );
}

type BottomNavigationProps = {
  activeTab: TabKey;
  onChange: (tab: TabKey) => void;
  profileName: string;
  profilePhoto: string;
};

function BottomNavigation({
  activeTab,
  onChange,
  profileName,
  profilePhoto,
}: BottomNavigationProps) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <Button
        asChild
        variant="ghost"
        className={`nav-item${activeTab === "meet" ? " is-active" : ""}`}
        aria-current={activeTab === "meet" ? "page" : undefined}
      >
        <Link
          to={routeByTab.meet}
          onClick={() => {
            onChange("meet");
          }}
        >
          <span className="nav-icon-wrap">
            <Heart aria-hidden="true" fill={activeTab === "meet" ? "currentColor" : "none"} />
          </span>
          <span className="nav-label">Meet</span>
        </Link>
      </Button>
      <Button
        asChild
        variant="ghost"
        className={`nav-item${activeTab === "discover" ? " is-active" : ""}`}
        aria-current={activeTab === "discover" ? "page" : undefined}
      >
        <Link
          to={routeByTab.discover}
          onClick={() => {
            onChange("discover");
          }}
        >
          <span className="nav-icon-wrap">
            <Compass aria-hidden="true" />
          </span>
          <span className="nav-label">Discover</span>
        </Link>
      </Button>
      <Button
        asChild
        variant="ghost"
        className={`nav-item${activeTab === "likes" ? " is-active" : ""}`}
        aria-current={activeTab === "likes" ? "page" : undefined}
      >
        <Link
          to={routeByTab.likes}
          onClick={() => {
            onChange("likes");
          }}
        >
          <span className="nav-icon-wrap">
            <Heart aria-hidden="true" fill={activeTab === "likes" ? "currentColor" : "none"} />
          </span>
          <span className="nav-count">2</span>
          <span className="nav-label">Likes</span>
        </Link>
      </Button>
      <Button
        asChild
        variant="ghost"
        className={`nav-item${activeTab === "messages" ? " is-active" : ""}`}
        aria-current={activeTab === "messages" ? "page" : undefined}
      >
        <Link
          to={routeByTab.messages}
          onClick={() => {
            onChange("messages");
          }}
        >
          <span className="nav-icon-wrap">
            <MessageCircle
              aria-hidden="true"
              fill={activeTab === "messages" ? "currentColor" : "none"}
            />
          </span>
          <span className="nav-label">Messages</span>
        </Link>
      </Button>
      <Button
        asChild
        variant="ghost"
        className={`nav-item${activeTab === "me" ? " is-active" : ""}`}
        aria-current={activeTab === "me" ? "page" : undefined}
      >
        <Link
          to={routeByTab.me}
          onClick={() => {
            onChange("me");
          }}
        >
          <span className={`nav-icon-wrap${profilePhoto.length > 0 ? " nav-profile-photo" : ""}`}>
            {profilePhoto.length > 0 ? (
              <img src={profilePhoto} alt="" />
            ) : profileName.trim().length > 0 ? (
              <span className="nav-profile-initial" aria-hidden="true">
                {profileName.trim().charAt(0).toUpperCase()}
              </span>
            ) : (
              <UserRound aria-hidden="true" />
            )}
          </span>
          <span className="nav-label">Me</span>
        </Link>
      </Button>
    </nav>
  );
}

type MeetScreenProps = {
  profile: Profile;
  suggestions: Array<Profile>;
  detailsOpen: boolean;
  onDecision: (liked: boolean, special?: boolean) => void;
  onUndo: () => void;
  onToggleDetails: () => void;
  onFilters: () => void;
  onMessage: (conversationId: string) => void;
};

function MeetScreen({
  profile,
  suggestions,
  detailsOpen,
  onDecision,
  onUndo,
  onToggleDetails,
  onFilters,
  onMessage,
}: MeetScreenProps) {
  return (
    <div className="discovery-layout">
      <aside className="discovery-aside discovery-aside-left">
        <p className="eyebrow">A LITTLE CLOSER</p>
        <h2>Good connections start with curiosity.</h2>
        <p className="aside-copy">
          Find people nearby who share your pace, your interests, or your next favorite place.
        </p>
        <div className="aside-rule" />
        <p className="aside-label">YOUR DISCOVERY</p>
        <p className="aside-value">People nearby</p>
        <p className="aside-detail">Thoughtful profiles, one hello at a time.</p>
        <Button variant="outline" className="aside-action" onClick={onFilters}>
          <SlidersHorizontal /> Preferences
        </Button>
      </aside>

      <section className="discover-center" aria-label="Meet people">
        <article className="profile-card" aria-label={`${profile.name}, age ${profile.age}`}>
          <img
            className="profile-photo"
            src={profile.photo}
            alt={`${profile.name} outdoors in the city`}
            fetchPriority="high"
            decoding="async"
          />
          <div className="profile-progress" aria-label="Profile photo 1 of 1">
            <span />
          </div>
          <div className="profile-topline">
            <span className="online-pill">
              <span className="online-dot" /> Active recently
            </span>
          </div>

          <div className="profile-action-stack" aria-label="Profile actions">
            <Button
              variant="ghost"
              size="icon"
              className={`photo-action photo-action-view${detailsOpen ? " is-selected" : ""}`}
              title={detailsOpen ? "Hide profile details" : "View profile"}
              aria-label={detailsOpen ? "Hide profile details" : "View profile"}
              aria-expanded={detailsOpen}
              onClick={() => {
                onToggleDetails();
              }}
            >
              <UserRound />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="photo-action photo-action-message"
              title={`Send a message to ${profile.name}`}
              aria-label={`Send a message to ${profile.name}`}
              onClick={() => {
                onMessage(profile.id);
              }}
            >
              <Send />
            </Button>
            <Button
              variant="brand"
              size="icon"
              className="photo-action photo-action-primary"
              title="Like this profile"
              aria-label="Like this profile"
              onClick={() => {
                onDecision(true);
              }}
            >
              <Heart fill="currentColor" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="photo-action photo-action-pass"
              title="Pass on this profile"
              aria-label="Pass on this profile"
              onClick={() => {
                onDecision(false);
              }}
            >
              <X />
            </Button>
            <Button
              variant="outline"
              size="icon"
              className="photo-action photo-action-undo"
              title="Undo last choice"
              aria-label="Undo last choice"
              onClick={onUndo}
            >
              <RotateCcw />
            </Button>
          </div>

          <div className="profile-details">
            <p className="profile-location">
              <MapPin aria-hidden="true" /> {profile.location}
            </p>
            <h2 className="profile-name">
              {profile.name}, {profile.age}
              <BadgeCheck aria-label="Verified profile" />
            </h2>
            <p className="profile-occupation">{profile.occupation}</p>
            <div className="profile-tags" aria-label="Interests">
              {profile.tags.map((tag) => (
                <span className="profile-tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
            {detailsOpen ? <p className="profile-bio">{profile.bio}</p> : null}
          </div>
        </article>
      </section>

      <aside className="discovery-aside discovery-aside-right">
        <div className="aside-list-heading">
          <div>
            <p className="eyebrow">FRESH FACES</p>
            <h2>Recently nearby</h2>
          </div>
          <span className="nearby-count">{suggestions.length}</span>
        </div>
        <div className="nearby-list">
          {suggestions.map((suggestion) => (
            <div className="nearby-person" key={suggestion.id}>
              <img src={suggestion.photo} alt="" loading="lazy" decoding="async" />
              <div>
                <p className="nearby-name">
                  {suggestion.name}, {suggestion.age}
                </p>
                <p className="nearby-distance">{suggestion.location.split(" · ")[0]}</p>
              </div>
            </div>
          ))}
        </div>
        <div className="aside-rule" />
        <p className="aside-detail">The best conversations often begin with a small detail.</p>
      </aside>
    </div>
  );
}

type ExploreScreenProps = {
  profiles: Array<Profile>;
  onSelect: (profileId: string) => void;
};

function ExploreScreen({ profiles: discoverProfiles, onSelect }: ExploreScreenProps) {
  return (
    <section className="content-page explore-page" aria-labelledby="explore-title">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">DISCOVER</p>
          <h1 id="explore-title">Find your kind of people</h1>
          <p className="screen-subtitle">A good match can start anywhere.</p>
        </div>
        <div className="location-pill">
          <MapPin aria-hidden="true" />
          <span>Nearby</span>
        </div>
      </div>
      <div className="explore-grid">
        {discoverProfiles.map((profile) => (
          <Button
            key={profile.id}
            variant="ghost"
            className="explore-profile"
            aria-label={`Meet ${profile.name}, age ${profile.age}`}
            onClick={() => {
              onSelect(profile.id);
            }}
          >
            <img src={profile.photo} alt="" loading="lazy" decoding="async" />
            <span className="explore-profile-copy">
              <span className="explore-profile-name">
                {profile.name}, {profile.age}
                <BadgeCheck aria-hidden="true" />
              </span>
              <span className="explore-profile-location">
                <MapPin aria-hidden="true" /> {profile.location}
              </span>
            </span>
          </Button>
        ))}
      </div>
    </section>
  );
}
type FiltersPanelProps = {
  maximumAge: number;
  distance: number;
  verifiedOnly: boolean;
  expandSearch: boolean;
  onAgeChange: (value: number) => void;
  onDistanceChange: (value: number) => void;
  onVerifiedChange: (value: boolean) => void;
  onExpandChange: (value: boolean) => void;
  onClose: () => void;
  onSave: () => void;
};

function FiltersPanel({
  maximumAge,
  distance,
  verifiedOnly,
  expandSearch,
  onAgeChange,
  onDistanceChange,
  onVerifiedChange,
  onExpandChange,
  onClose,
  onSave,
}: FiltersPanelProps) {
  return (
    <section className="filter-panel" aria-labelledby="filter-title">
      <div className="filter-heading">
        <div>
          <p className="eyebrow">YOUR PREFERENCES</p>
          <h2 id="filter-title">Discovery filters</h2>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="header-icon"
          title="Close filters"
          aria-label="Close filters"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <div className="filter-grid">
        <div className="range-field">
          <label htmlFor="maximum-age">
            Age range <strong>18–{maximumAge}</strong>
          </label>
          <Input
            id="maximum-age"
            className="range-control"
            type="range"
            min="25"
            max="60"
            value={maximumAge}
            onChange={(event) => {
              onAgeChange(Number(event.currentTarget.value));
            }}
          />
        </div>
        <div className="range-field">
          <label htmlFor="distance-range">
            Distance <strong>{distance} km</strong>
          </label>
          <Input
            id="distance-range"
            className="range-control"
            type="range"
            min="5"
            max="100"
            step="5"
            value={distance}
            onChange={(event) => {
              onDistanceChange(Number(event.currentTarget.value));
            }}
          />
        </div>
        <div className="filter-switch-row">
          <div>
            <label htmlFor="verified-only">Verified profiles</label>
            <p>Show people with a verified photo.</p>
          </div>
          <Switch id="verified-only" checked={verifiedOnly} onCheckedChange={onVerifiedChange} />
        </div>
        <div className="filter-switch-row">
          <div>
            <label htmlFor="expand-search">Expand search area</label>
            <p>Include nearby neighborhoods.</p>
          </div>
          <Switch id="expand-search" checked={expandSearch} onCheckedChange={onExpandChange} />
        </div>
      </div>
      <Button variant="brand" className="filter-save" onClick={onSave}>
        Save preferences
      </Button>
    </section>
  );
}

type LikesScreenProps = {
  view: LikesView;
  profiles: Array<Profile>;
  onChangeView: (view: LikesView) => void;
  onMessage: (conversationId: string) => void;
};

function LikesScreen({ view, profiles: shownProfiles, onChangeView, onMessage }: LikesScreenProps) {
  const tabs: Array<{ key: LikesView; label: string }> = [
    { key: "received", label: "Received" },
    { key: "visitors", label: "Visitors" },
    { key: "sent", label: "Sent" },
  ];

  return (
    <section className="content-page" aria-labelledby="likes-title">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">GOOD SIGNS</p>
          <h1 id="likes-title">Likes</h1>
          <p className="screen-subtitle">A little curiosity can go a long way.</p>
        </div>
      </div>
      <div className="segmented-tabs" role="tablist" aria-label="Likes activity">
        {tabs.map((tab) => (
          <Button
            key={tab.key}
            variant={view === tab.key ? "secondary" : "ghost"}
            className="segment-tab"
            role="tab"
            aria-selected={view === tab.key}
            onClick={() => {
              onChangeView(tab.key);
            }}
          >
            {tab.label}
          </Button>
        ))}
      </div>
      {shownProfiles.length > 0 ? (
        <div className="likes-grid">
          {shownProfiles.map((profile) => (
            <article className="member-tile" key={profile.id}>
              <img
                src={profile.photo}
                alt={`${profile.name}, ${profile.age}`}
                loading="lazy"
                decoding="async"
              />
              <div className="member-tile-shade" />
              <div className="member-tile-content">
                <div>
                  <h2>
                    {profile.name}, {profile.age}
                  </h2>
                  <p>{profile.location}</p>
                </div>
                <Button
                  variant="brand"
                  size="icon"
                  className="member-message"
                  title={`Message ${profile.name}`}
                  aria-label={`Message ${profile.name}`}
                  onClick={() => {
                    onMessage(profile.id);
                  }}
                >
                  <MessageCircle />
                </Button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Heart aria-hidden="true" />
          <h2>No outgoing likes yet</h2>
          <p>When someone catches your eye, you’ll find them here.</p>
        </div>
      )}
    </section>
  );
}

type InboxScreenProps = {
  activeConversation: Conversation | null;
  activeConversationId: string | null;
  newLikes: Array<Profile>;
  pinnedConversationIds: Array<string>;
  savedConversations: Array<SavedConversation>;
  sortOrder: ConversationSortOrder;
  sentMessages: Array<SavedMessage>;
  messageDraft: string;
  chatDataLoading: boolean;
  messageSaving: boolean;
  onOpenLikes: () => void;
  onOpen: (conversationId: string) => void;
  onTogglePin: (conversationId: string) => void;
  onSortOrderChange: (sortOrder: ConversationSortOrder) => void;
  onBack: () => void;
  onDraftChange: (value: string) => void;
  onSend: (event: SyntheticEvent<HTMLFormElement>) => void;
};

function InboxScreen({
  activeConversation,
  activeConversationId,
  newLikes,
  pinnedConversationIds,
  savedConversations,
  sortOrder,
  sentMessages,
  messageDraft,
  chatDataLoading,
  messageSaving,
  onOpenLikes,
  onOpen,
  onTogglePin,
  onSortOrderChange,
  onBack,
  onDraftChange,
  onSend,
}: InboxScreenProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread">("all");
  const transcriptRef = useRef<HTMLDivElement | null>(null);
  const messagesForConversation =
    activeConversation === null
      ? []
      : sentMessages.filter((message) => message.conversationId === activeConversation.id);

  useEffect(() => {
    const transcript = transcriptRef.current;
    if (transcript !== null) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }, [activeConversationId, chatDataLoading, messagesForConversation.length]);

  const filteredConversations = conversations
    .flatMap((conversation, originalPosition) => {
      const matchesSearch = `${conversation.name} ${conversation.preview}`
        .toLowerCase()
        .includes(searchQuery.trim().toLowerCase());
      const matchesFilter = inboxFilter === "all" || conversation.unread;
      if (matchesSearch && matchesFilter) {
        return [{ conversation, originalPosition }];
      }
      return [];
    })
    .toSorted((first, second) => {
      const firstSavedConversation = savedConversations.find(
        (conversation) => conversation.id === first.conversation.id,
      );
      const secondSavedConversation = savedConversations.find(
        (conversation) => conversation.id === second.conversation.id,
      );
      return compareConversationOrder(
        {
          isPinned: pinnedConversationIds.includes(first.conversation.id),
          lastMessageAt: firstSavedConversation?.lastMessageAt ?? null,
          fallbackOrder: first.originalPosition,
        },
        {
          isPinned: pinnedConversationIds.includes(second.conversation.id),
          lastMessageAt: secondSavedConversation?.lastMessageAt ?? null,
          fallbackOrder: second.originalPosition,
        },
        sortOrder,
      );
    })
    .map(({ conversation }) => conversation);

  return (
    <section
      className="content-page inbox-page"
      aria-labelledby="messages-title"
      aria-busy={chatDataLoading}
    >
      <div className="inbox-layout">
        <div
          className={`conversation-column${activeConversation === null ? "" : " is-hidden-mobile"}`}
        >
          <div className="inbox-overview">
            <div className="screen-heading inbox-screen-heading">
              <div>
                <p className="eyebrow">IN GOOD COMPANY</p>
                <h1 id="messages-title">Messages</h1>
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className={`header-icon inbox-filter-button${sortOrder === "oldest" ? " is-active" : ""}`}
                    title="Filter chats by last message"
                    aria-label="Filter chats by last message"
                    disabled={chatDataLoading}
                  >
                    <ListFilter aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="inbox-sort-menu">
                  <DropdownMenuLabel>Order by last message</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    value={sortOrder}
                    onValueChange={(value) => {
                      if (value === "newest" || value === "oldest") {
                        onSortOrderChange(value);
                      }
                    }}
                  >
                    <DropdownMenuRadioItem value="newest">
                      Newest messages first
                    </DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="oldest">
                      Oldest messages first
                    </DropdownMenuRadioItem>
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            <p className="screen-subtitle inbox-subtitle">Keep a good conversation going.</p>
            <div className="inbox-tabs" role="tablist" aria-label="Conversation filter">
              <Button
                variant="ghost"
                role="tab"
                aria-selected={inboxFilter === "all"}
                className={`inbox-tab${inboxFilter === "all" ? " is-active" : ""}`}
                onClick={() => {
                  setInboxFilter("all");
                }}
              >
                All chats
              </Button>
              <Button
                variant="ghost"
                role="tab"
                aria-selected={inboxFilter === "unread"}
                className={`inbox-tab${inboxFilter === "unread" ? " is-active" : ""}`}
                onClick={() => {
                  setInboxFilter("unread");
                }}
              >
                Unread
                <span className="inbox-tab-count">
                  {conversations.filter((conversation) => conversation.unread).length}
                </span>
              </Button>
            </div>
            <div className="inbox-search">
              <Search aria-hidden="true" />
              <Input
                className="inbox-search-input"
                type="text"
                value={searchQuery}
                onChange={(event) => {
                  setSearchQuery(event.currentTarget.value);
                }}
                placeholder="Search conversations"
                aria-label="Search conversations"
              />
              {searchQuery.length > 0 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="inbox-search-clear"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery("");
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </div>
            {newLikes.length > 0 ? (
              <Button variant="ghost" className="inbox-likes-callout" onClick={onOpenLikes}>
                <span className="inbox-likes-avatars" aria-hidden="true">
                  {newLikes.slice(0, 2).map((profile) => (
                    <img
                      key={profile.id}
                      src={profile.photo}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  ))}
                </span>
                <span className="inbox-likes-copy">
                  <span className="inbox-highlight-label">A little attention</span>
                  <span className="inbox-likes-title">
                    {newLikes.length} {newLikes.length === 1 ? "person likes" : "people like"} you
                  </span>
                  <span className="inbox-likes-note">Take a look at your likes</span>
                </span>
                <span className="inbox-likes-action">
                  View <ChevronRight aria-hidden="true" />
                </span>
              </Button>
            ) : null}
          </div>
          <div className="inbox-list-heading">
            <h2>Recent conversations</h2>
            <span>{filteredConversations.length}</span>
          </div>
          {chatDataLoading ? (
            <div className="chat-sync-status" role="status">
              <ChatiamuMark animated className="chat-sync-loading-mark" />
              <span>Loading your saved chats…</span>
            </div>
          ) : null}
          <div className="conversation-list" aria-label="Recent conversations">
            {filteredConversations.length > 0 ? (
              filteredConversations.map((conversation) => {
                const isPinned = pinnedConversationIds.includes(conversation.id);
                const latestMessage = sentMessages
                  .filter((message) => message.conversationId === conversation.id)
                  .toSorted((first, second) => first.createdAt.localeCompare(second.createdAt))
                  .at(-1);
                const preview = latestMessage?.text ?? conversation.preview;
                const time =
                  latestMessage === undefined
                    ? conversation.time
                    : new Date(latestMessage.createdAt).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      });
                return (
                  <div
                    className={`conversation-row${activeConversationId === conversation.id ? " is-selected" : ""}${conversation.unread ? " is-unread" : ""}${isPinned ? " is-pinned" : ""}`}
                    key={conversation.id}
                  >
                    <Button
                      variant="ghost"
                      className="conversation-open"
                      aria-pressed={activeConversationId === conversation.id}
                      onClick={() => {
                        onOpen(conversation.id);
                      }}
                    >
                      <img src={conversation.photo} alt="" loading="lazy" decoding="async" />
                      <span className="conversation-copy">
                        <span className="conversation-title">
                          {conversation.name}
                          {isPinned ? (
                            <Pin className="conversation-pin-indicator" aria-label="Pinned" />
                          ) : null}
                          {conversation.unread ? (
                            <span className="unread-dot" aria-label="Unread" />
                          ) : null}
                        </span>
                        <span className="conversation-preview">{preview}</span>
                      </span>
                      <span className="conversation-time">{time}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`conversation-pin${isPinned ? " is-pinned" : ""}`}
                      title={
                        isPinned
                          ? `Unpin ${conversation.name} chat`
                          : `Pin ${conversation.name} chat`
                      }
                      aria-label={
                        isPinned
                          ? `Unpin ${conversation.name} chat`
                          : `Pin ${conversation.name} chat`
                      }
                      aria-pressed={isPinned}
                      disabled={chatDataLoading}
                      onClick={() => {
                        onTogglePin(conversation.id);
                      }}
                    >
                      <Pin aria-hidden="true" fill={isPinned ? "currentColor" : "none"} />
                    </Button>
                  </div>
                );
              })
            ) : (
              <div className="conversation-empty" role="status">
                <Search aria-hidden="true" />
                <p>No conversations found</p>
                <span>Try another name or message.</span>
              </div>
            )}
          </div>
        </div>

        {activeConversation === null ? (
          <div className="empty-chat">
            <MessageCircle aria-hidden="true" />
            <p>Choose a conversation to pick up where you left off.</p>
          </div>
        ) : (
          <section
            className="chat-panel"
            aria-label={`Conversation with ${activeConversation.name}`}
          >
            <header className="chat-header">
              <div className="chat-contact">
                <Button
                  variant="ghost"
                  size="icon"
                  className="header-icon chat-back"
                  title="Back to messages"
                  aria-label="Back to messages"
                  onClick={onBack}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <img className="chat-avatar" src={activeConversation.photo} alt="" />
                <div className="chat-contact-copy">
                  <h2>{activeConversation.name}</h2>
                  <p>
                    <span className="chat-presence-dot" />
                    Connected nearby
                  </p>
                </div>
              </div>
              <div className="chat-header-actions">
                <Button
                  variant="ghost"
                  size="icon"
                  className="chat-header-action"
                  title="Video calls are coming soon"
                  aria-label="Video calls are coming soon"
                  disabled
                >
                  <Video aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="chat-header-action"
                  title="Voice calls are coming soon"
                  aria-label="Voice calls are coming soon"
                  disabled
                >
                  <Phone aria-hidden="true" />
                </Button>
              </div>
            </header>
            <div className="chat-transcript" aria-live="polite" ref={transcriptRef}>
              <p className="chat-date">
                <span>Today</span>
              </p>
              <div className="message-bubble message-incoming">
                <span>Hey, I found a new little gallery you might like.</span>
                <span className="message-meta">2:13 PM</span>
              </div>
              <div className="message-bubble message-outgoing">
                <span>That sounds lovely. I’m always up for a new place.</span>
                <span className="message-meta">
                  2:14 PM <CheckCheck aria-hidden="true" />
                </span>
              </div>
              {messagesForConversation.map((message) => (
                <div className="message-bubble message-outgoing" key={message.id}>
                  <span>{message.text}</span>
                  <span className="message-meta">
                    Now <CheckCheck aria-hidden="true" />
                  </span>
                </div>
              ))}
            </div>
            <form className="chat-composer" onSubmit={onSend}>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                className="chat-tool-button"
                title="Attachments are coming soon"
                aria-label="Attachments are coming soon"
                disabled
              >
                <Plus aria-hidden="true" />
              </Button>
              <div className="chat-input-wrap">
                <Input
                  className="chat-composer-input"
                  type="text"
                  value={messageDraft}
                  onChange={(event) => {
                    onDraftChange(event.currentTarget.value);
                  }}
                  placeholder="Message"
                  aria-label="Write a message"
                  maxLength={4000}
                  onFocus={() => {
                    const transcript = transcriptRef.current;
                    if (transcript !== null) {
                      transcript.scrollTop = transcript.scrollHeight;
                    }
                  }}
                />
              </div>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                className="chat-tool-button chat-camera-button"
                title="Photo sharing is coming soon"
                aria-label="Photo sharing is coming soon"
                disabled
              >
                <Camera aria-hidden="true" />
              </Button>
              <Button
                variant="brand"
                size="icon"
                className="chat-send-button"
                type={messageDraft.trim().length > 0 ? "submit" : "button"}
                title={
                  messageDraft.trim().length > 0 ? "Send message" : "Voice messages are coming soon"
                }
                aria-label={
                  messageDraft.trim().length > 0 ? "Send message" : "Voice messages are coming soon"
                }
                disabled={chatDataLoading || messageSaving || messageDraft.trim().length === 0}
              >
                {messageDraft.trim().length > 0 ? (
                  <Send aria-hidden="true" />
                ) : (
                  <Mic aria-hidden="true" />
                )}
              </Button>
            </form>
          </section>
        )}
      </div>
    </section>
  );
}

type ProfileScreenProps = {
  profileName: string;
  profileBio: string;
  profilePhoto: string;
  chatAccount: ChatAccount | null;
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
  onNameChange: (value: string) => void;
  onBioChange: (value: string) => void;
  onProfilePhotoChange: (event: SyntheticEvent<HTMLInputElement>) => void;
  onSave: (event: SyntheticEvent<HTMLFormElement>) => void;
  onPremium: () => void;
  onSignInToSync: () => void;
  onSignOut: () => void;
  onFilters: () => void;
  onLikes: () => void;
  onNotice: (message: string) => void;
};

function ProfileScreen({
  profileName,
  profileBio,
  profilePhoto,
  chatAccount,
  darkMode,
  onDarkModeChange,
  onNameChange,
  onBioChange,
  onProfilePhotoChange,
  onSave,
  onPremium,
  onSignInToSync,
  onSignOut,
  onFilters,
  onLikes,
  onNotice,
}: ProfileScreenProps) {
  return (
    <section className="content-page profile-page" aria-labelledby="profile-title">
      <div className="screen-heading">
        <div>
          <p className="eyebrow">YOUR SPACE</p>
          <h1 id="profile-title">Your profile</h1>
          <p className="screen-subtitle">Let people meet the person behind the first hello.</p>
        </div>
      </div>

      <div className="profile-editor-layout">
        <form className="profile-editor" onSubmit={onSave}>
          <div className="profile-editor-heading">
            <div className="profile-photo-control">
              {profilePhoto.length > 0 ? (
                <img
                  className="profile-placeholder-avatar profile-photo-preview"
                  src={profilePhoto}
                  alt={
                    profileName.trim().length > 0
                      ? `${profileName.trim()} profile photo`
                      : "Your profile photo"
                  }
                />
              ) : (
                <div className="profile-placeholder-avatar" aria-hidden="true">
                  {profileName.trim().length > 0 ? (
                    <span>{profileName.trim().charAt(0).toUpperCase()}</span>
                  ) : (
                    <UserRound />
                  )}
                </div>
              )}
              <Input
                id="profile-photo-input"
                className="profile-photo-file"
                type="file"
                accept="image/*"
                aria-label="Choose your profile photo"
                onChange={onProfilePhotoChange}
              />
              <label className="profile-photo-label" htmlFor="profile-photo-input">
                {profilePhoto.length > 0 ? "Change photo" : "Add photo"}
              </label>
            </div>
            <div>
              <p className="eyebrow">START WITH YOU</p>
              <h2>{profileName.trim().length > 0 ? profileName : "Your name"}</h2>
              <p>Add a few details to make a connection feel more personal.</p>
            </div>
          </div>
          <div className="profile-field">
            <label htmlFor="profile-name">Name</label>
            <Input
              id="profile-name"
              type="text"
              value={profileName}
              onChange={(event) => {
                onNameChange(event.currentTarget.value);
              }}
              placeholder="What should people call you?"
            />
          </div>
          <div className="profile-field">
            <label htmlFor="profile-bio">A little about you</label>
            <Input
              id="profile-bio"
              type="text"
              value={profileBio}
              onChange={(event) => {
                onBioChange(event.currentTarget.value);
              }}
              placeholder="A place, a passion, or a perfect Sunday…"
            />
          </div>
          <Button variant="brand" type="submit" className="profile-save">
            Save profile
          </Button>
        </form>

        <div className="profile-side-content">
          <section className="premium-promo" aria-labelledby="premium-promo-title">
            <div className="premium-promo-heading">
              <div>
                <p className="eyebrow">A LITTLE MORE ROOM</p>
                <h2 id="premium-promo-title">CHATIAMU Premium</h2>
              </div>
              <Crown aria-hidden="true" />
            </div>
            <p>More ways to find the conversations you’re looking for.</p>
            <Button variant="brand" onClick={onPremium}>
              Explore Premium
            </Button>
          </section>

          <section className="profile-links" aria-labelledby="profile-links-title">
            <p className="eyebrow" id="profile-links-title">
              YOUR CHATIAMU
            </p>
            <div className="appearance-setting">
              <div className="appearance-copy">
                <span className="appearance-title">Dark mode</span>
                <span className="appearance-state">{darkMode ? "On" : "Off"}</span>
              </div>
              <Switch
                checked={darkMode}
                onCheckedChange={onDarkModeChange}
                aria-label="Dark mode"
              />
            </div>
            <div className="account-sync-setting">
              <div className="account-sync-copy">
                <span className="appearance-title">Chat sync</span>
                <span className="appearance-state">
                  {chatAccount?.email ?? "Sign in to sync your conversations"}
                </span>
              </div>
              <Button
                variant="ghost"
                className="account-sync-action"
                onClick={chatAccount === null ? onSignInToSync : onSignOut}
              >
                {chatAccount === null ? "Sign in" : "Sign out"}
              </Button>
            </div>
            <Button variant="ghost" className="profile-link-row" onClick={onLikes}>
              <Heart aria-hidden="true" />
              <span>People who like you</span>
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button variant="ghost" className="profile-link-row" onClick={onFilters}>
              <SlidersHorizontal aria-hidden="true" />
              <span>Discovery preferences</span>
              <ChevronRight aria-hidden="true" />
            </Button>
            <Button
              variant="ghost"
              className="profile-link-row"
              onClick={() => {
                onNotice("Account privacy settings are not connected in this preview.");
              }}
            >
              <BadgeCheck aria-hidden="true" />
              <span>Privacy and verification</span>
              <ChevronRight aria-hidden="true" />
            </Button>
          </section>
        </div>
      </div>
    </section>
  );
}

type PremiumScreenProps = {
  onBack: () => void;
};

function PremiumScreen({ onBack }: PremiumScreenProps) {
  return (
    <section className="premium-screen" aria-labelledby="premium-title">
      <Button variant="ghost" className="premium-back" onClick={onBack}>
        <ArrowLeft aria-hidden="true" /> Back to your profile
      </Button>
      <div className="premium-content">
        <div className="premium-emblem" aria-hidden="true">
          <Crown />
        </div>
        <p className="eyebrow">CHATIAMU PREMIUM</p>
        <h1 id="premium-title">More room for the connections that matter.</h1>
        <p className="premium-description">
          A considered set of extras for people who want to meet with more intention.
        </p>
        <ul className="premium-benefits">
          <li>
            <Heart aria-hidden="true" /> See the people who already like you
          </li>
          <li>
            <Compass aria-hidden="true" /> Discover beyond your usual neighborhood
          </li>
          <li>
            <BadgeCheck aria-hidden="true" /> Give your profile a little more visibility
          </li>
        </ul>
        <p className="premium-preview-note">
          Membership plans and payments are not connected in this preview.
        </p>
        <Button variant="brand" className="premium-return" onClick={onBack}>
          Return to your profile
        </Button>
      </div>
    </section>
  );
}
