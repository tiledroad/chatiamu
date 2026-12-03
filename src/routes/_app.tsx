import { useCallback, useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowLeft,
  BadgeCheck,
  ChevronRight,
  Compass,
  Crown,
  Heart,
  MapPin,
  MessageCircle,
  RotateCcw,
  Copy,
  Search,
  Send,
  SlidersHorizontal,
  UserRound,
  X,
  Zap,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ChatAuthGate } from "@/components/ChatAuthGate";
import { ChatiamuMark } from "@/components/ChatiamuMark";
import { IdentityRecoveryDialog } from "@/components/IdentityRecoveryDialog";
import { IdentitySearchScreen } from "@/components/IdentitySearchScreen";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { UsernameField } from "@/components/UsernameField";
import { loadChatData, saveChatPin, saveChatSortOrder } from "@/lib/chat-data";
import type { SavedMessage } from "@/lib/chat-data";
import { MessagingWorkspace } from "@/components/MessagingWorkspace";
import {
  ensureMemberProfile,
  updateMemberProfile,
  updateMemberProfilePhoto,
  updateUsernameDiscovery,
} from "@/lib/messaging";
import type { MemberProfile } from "@/lib/messaging";
import { createAccountRecoveryCode } from "@/lib/identity.functions";
import { copyToClipboard } from "@/lib/clipboard";
import { supabase } from "@/integrations/supabase/client";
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
  return { id: session.user.id };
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

export const Route = createFileRoute("/_app")({
  component: Index,
});

function Index() {
  const navigate = useNavigate();
  const currentPathname = useRouterState({ select: (state) => state.location.pathname });
  const currentSearch = useRouterState({ select: (state) => state.location.searchStr });
  const requestedConversationId = new URLSearchParams(currentSearch).get("chat");
  const searchOpen = currentPathname === "/search";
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
  const [conversationSortOrder, setConversationSortOrder] =
    useState<ConversationSortOrder>("newest");
  const [sentMessages, setSentMessages] = useState<Array<SavedMessage>>([]);
  const [chatAccount, setChatAccount] = useState<ChatAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [chatDataLoading, setChatDataLoading] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileUsername, setProfileUsername] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [memberProfile, setMemberProfile] = useState<MemberProfile | null>(null);
  const [profileIsDiscoverable, setProfileIsDiscoverable] = useState(false);
  const [profileUsernameSearchEnabled, setProfileUsernameSearchEnabled] = useState(false);
  const [profilePhoto, setProfilePhoto] = useState("");
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [notice, setNotice] = useState("");
  const generateRecoveryCode = useServerFn(createAccountRecoveryCode);

  useEffect(() => {
    return () => {
      if (profilePhoto.startsWith("blob:")) {
        URL.revokeObjectURL(profilePhoto);
      }
    };
  }, [profilePhoto]);

  useEffect(() => {
    const isMessageThread =
      requestedConversationId !== null &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(requestedConversationId);
    setActiveConversationId(
      currentPathname === "/messages" && isMessageThread ? requestedConversationId : null,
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
    let active = true;
    if (chatAccountId === null) {
      setMemberProfile(null);
      setProfileUsername("");
      setProfileUsernameSearchEnabled(false);
      setProfileIsDiscoverable(false);
      setProfilePhoto("");
      setProfilePhotoFile(null);
    } else {
      void (async () => {
        try {
          const profile = await ensureMemberProfile(chatAccountId);
          let signedAvatarUrl = "";
          if (profile.avatar_path !== null) {
            const avatar = await supabase.storage
              .from("chatiamu-profile-photos")
              .createSignedUrl(profile.avatar_path, 3600);
            if (avatar.error === null) {
              signedAvatarUrl = avatar.data.signedUrl;
            }
          }
          if (active) {
            setMemberProfile(profile);
            setProfileName(profile.display_name);
            setProfileUsername(profile.username);
            setProfileBio(profile.bio);
            setProfileIsDiscoverable(profile.is_discoverable);
            setProfileUsernameSearchEnabled(profile.username_search_enabled);
            setProfilePhoto(signedAvatarUrl);
          }
        } catch {
          if (active) {
            setNotice("Your member profile could not be loaded.");
          }
        }
      })();
    }
    return () => {
      active = false;
    };
  }, [chatAccountId]);

  useEffect(() => {
    let cancelled = false;
    if (chatAccountId === null) {
      setPinnedConversationIds([]);
      setConversationSortOrder("newest");
      setSentMessages([]);
      setChatDataLoading(false);
    } else {
      setChatDataLoading(true);
      void loadChatData()
        .then((snapshot) => {
          if (!cancelled) {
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

  const openThread = useCallback((threadId: string | null): void => {
    if (threadId === null) {
      setActiveConversationId(null);
      void navigate({ to: "/messages", search: {}, replace: true });
      return;
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(threadId)) {
      setActiveConversationId(null);
      void navigate({ to: "/messages", search: {}, replace: true });
      setNotice("A mutual match is needed before you can chat.");
      return;
    }
    setActiveConversationId(threadId);
    void navigate({ to: "/messages", search: { chat: threadId } });
    setNotice("");
  }, [navigate]);

  function openConversation(conversationId: string): void {
    openThread(conversationId);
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

  async function saveProfile(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (chatAccount === null) {
      setNotice("Sign in to save a member profile.");
      return;
    }
    try {
      const current = memberProfile ?? await ensureMemberProfile(chatAccount.id);
      const updated = await updateMemberProfile(
        chatAccount.id,
        profileName.trim() || current.display_name,
        profileUsername,
        profileBio,
        profileIsDiscoverable,
      );
      setMemberProfile(updated);
      setProfileName(updated.display_name);
      setProfileUsername(updated.username);
      setProfileBio(updated.bio);
      setProfileIsDiscoverable(updated.is_discoverable);
      setProfileUsernameSearchEnabled(updated.username_search_enabled);
      if (profilePhotoFile !== null) {
        const withPhoto = await updateMemberProfilePhoto(chatAccount.id, profilePhotoFile);
        setMemberProfile(withPhoto);
        if (withPhoto.avatar_path !== null) {
          const avatar = await supabase.storage
            .from("chatiamu-profile-photos")
            .createSignedUrl(withPhoto.avatar_path, 3600);
          if (avatar.error === null) {
            setProfilePhoto(avatar.data.signedUrl);
          }
        }
        setProfilePhotoFile(null);
      }
      setNotice("Your member profile was saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Your profile could not be saved.");
    }
  }

  function changeProfilePhoto(event: SyntheticEvent<HTMLInputElement>): void {
    const imageFile = event.currentTarget.files?.item(0);
    if (imageFile === null || imageFile === undefined) {
      return;
    }
    if (
      !["image/jpeg", "image/png", "image/webp", "image/heic"].includes(imageFile.type) ||
      imageFile.size > 5_000_000
    ) {
      setNotice("Choose a JPEG, PNG, WebP, or HEIC photo under 5 MB.");
      event.currentTarget.value = "";
      return;
    }
    setProfilePhoto(URL.createObjectURL(imageFile));
    setProfilePhotoFile(imageFile);
    event.currentTarget.value = "";
  }

  async function changeUsernameSearchEnabled(enabled: boolean): Promise<void> {
    if (chatAccount === null) {
      return;
    }
    const previousValue = profileUsernameSearchEnabled;
    setProfileUsernameSearchEnabled(enabled);
    try {
      const updated = await updateUsernameDiscovery(chatAccount.id, enabled);
      setMemberProfile(updated);
      setNotice(
        enabled
          ? "People can now find you by username."
          : "You’re hidden from username searches; your Chatiamu ID remains searchable.",
      );
    } catch {
      setProfileUsernameSearchEnabled(previousValue);
      setNotice("Your username privacy setting couldn’t be changed.");
    }
  }

  async function handleCopyIdentity(value: string, label: string): Promise<void> {
    const result = await copyToClipboard(value);
    setNotice(
      result === "copied"
        ? `${label} copied successfully.`
        : result === "manual"
          ? `Copy the ${label.toLowerCase()} from the prompt.`
          : "Copy isn’t available on this device.",
    );
  }

  async function handleCreateRecoveryCode(): Promise<void> {
    try {
      const result = await generateRecoveryCode();
      setRecoveryCode(result.recoveryCode);
    } catch {
      setNotice("A recovery code couldn’t be created. Please try again.");
    }
  }

  function changeTab(tab: TabKey): void {
    clearNavigationState();
    navigateToTab(tab);
  }

  return (
    <div className={`chatiamu-shell${darkMode ? " dark" : ""}`}>
      <SiteHeader
        onFilters={openFilters}
        onBoost={openPremium}
        showSearch={!searchOpen && activeTab === "meet"}
        onSearch={() => {
          setFiltersOpen(false);
          void navigate({ to: "/search" });
        }}
      />
      <main className="main-view">
        <p className={`app-notice${notice.length > 0 ? " is-visible" : ""}`} role="status">
          {notice}
        </p>
        {searchOpen ? (
          authReady ? (
            chatAccount === null ? (
              <ChatAuthGate onRecoveryCode={setRecoveryCode} />
            ) : (
              <IdentitySearchScreen
                onBack={() => {
                  void navigate({ to: "/" });
                }}
                onOpenThread={(threadId) => {
                  openThread(threadId);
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
        {!searchOpen && activeTab === "meet" ? (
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
              <ChatAuthGate onRecoveryCode={setRecoveryCode} />
            ) : (
              <MessagingWorkspace
                userId={chatAccount.id}
                activeThreadId={activeConversationId}
                pinnedConversationIds={pinnedConversationIds}
                sortOrder={conversationSortOrder}
                legacyMessages={sentMessages}
                legacyLoading={chatDataLoading}
                onOpenThread={openThread}
                onToggleConversationPin={(threadId) => {
                  void togglePinnedConversation(threadId);
                }}
                onSortOrderChange={(sortOrder) => {
                  void changeConversationSortOrder(sortOrder);
                }}
                onProfileChange={(profile) => {
                  setMemberProfile(profile);
                  setProfileName(profile.display_name);
                  setProfileUsername(profile.username);
                  setProfileBio(profile.bio);
                  setProfileIsDiscoverable(profile.is_discoverable);
                  setProfileUsernameSearchEnabled(profile.username_search_enabled);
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
              username={profileUsername}
              profileBio={profileBio}
              profilePhoto={profilePhoto}
              chatAccount={chatAccount}
              memberProfile={memberProfile}
              discoverable={profileIsDiscoverable}
              onDiscoverabilityChange={setProfileIsDiscoverable}
              usernameSearchEnabled={profileUsernameSearchEnabled}
              onUsernameSearchChange={(enabled) => {
                void changeUsernameSearchEnabled(enabled);
              }}
              darkMode={darkMode}
              onDarkModeChange={setDarkMode}
              onNameChange={setProfileName}
              onUsernameChange={setProfileUsername}
              onBioChange={setProfileBio}
              onProfilePhotoChange={changeProfilePhoto}
              onCopyIdentity={(value, label) => {
                void handleCopyIdentity(value, label);
              }}
              onGenerateRecoveryCode={() => {
                void handleCreateRecoveryCode();
              }}
              onSave={(event) => { void saveProfile(event); }}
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
      {recoveryCode === null ? null : (
        <IdentityRecoveryDialog
          code={recoveryCode}
          onClose={() => {
            setRecoveryCode(null);
          }}
        />
      )}
      <Outlet />
    </div>
  );
}

type SiteHeaderProps = {
  onFilters: () => void;
  onBoost: () => void;
  onSearch: () => void;
  showSearch: boolean;
};

function SiteHeader({ onFilters, onBoost, onSearch, showSearch }: SiteHeaderProps) {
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
          {showSearch ? (
            <Button
              variant="ghost"
              size="icon"
              className="header-icon"
              title="Search by username or Chatiamu ID"
              aria-label="Search by username or Chatiamu ID"
              onClick={onSearch}
            >
              <Search />
            </Button>
          ) : null}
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

type ProfileScreenProps = {
  profileName: string;
  username: string;
  profileBio: string;
  profilePhoto: string;
  chatAccount: ChatAccount | null;
  memberProfile: MemberProfile | null;
  discoverable: boolean;
  onDiscoverabilityChange: (enabled: boolean) => void;
  usernameSearchEnabled: boolean;
  onUsernameSearchChange: (enabled: boolean) => void;
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
  onNameChange: (value: string) => void;
  onUsernameChange: (value: string) => void;
  onBioChange: (value: string) => void;
  onProfilePhotoChange: (event: SyntheticEvent<HTMLInputElement>) => void;
  onCopyIdentity: (value: string, label: string) => void;
  onGenerateRecoveryCode: () => void;
  onSave: (event: SyntheticEvent<HTMLFormElement>) => void;
  onPremium: () => void;
  onSignInToSync: () => void;
  onSignOut: () => void;
  onFilters: () => void;
  onLikes: () => void;
};

function ProfileScreen({
  profileName,
  username,
  profileBio,
  profilePhoto,
  chatAccount,
  memberProfile,
  discoverable,
  onDiscoverabilityChange,
  usernameSearchEnabled,
  onUsernameSearchChange,
  darkMode,
  onDarkModeChange,
  onNameChange,
  onUsernameChange,
  onBioChange,
  onProfilePhotoChange,
  onCopyIdentity,
  onGenerateRecoveryCode,
  onSave,
  onPremium,
  onSignInToSync,
  onSignOut,
  onFilters,
  onLikes,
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
                accept="image/jpeg,image/png,image/webp,image/heic"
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
          {chatAccount !== null && memberProfile !== null ? (
            <section className="identity-account-card" aria-label="Your CHATIAMU identity">
              <p className="eyebrow">YOUR IDENTITY</p>
              <div className="identity-copy-row">
                <div>
                  <span>Username</span>
                  <strong>@{username}</strong>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Copy username"
                  title="Copy username"
                  onClick={() => {
                    onCopyIdentity(username, "Username");
                  }}
                >
                  <Copy aria-hidden="true" />
                </Button>
              </div>
              <div className="identity-copy-row">
                <div>
                  <span>Permanent Chatiamu ID</span>
                  <strong>{memberProfile.chatiamu_id}</strong>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Copy Chatiamu ID"
                  title="Copy Chatiamu ID"
                  onClick={() => {
                    onCopyIdentity(memberProfile.chatiamu_id, "Chatiamu ID");
                  }}
                >
                  <Copy aria-hidden="true" />
                </Button>
              </div>
            </section>
          ) : null}
          <UsernameField
            id="profile-username"
            label="Username"
            value={username}
            currentUsername={memberProfile?.username ?? ""}
            disabled={chatAccount === null}
            onChange={onUsernameChange}
          />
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
          <div className="member-profile-visibility profile-discovery-setting">
            <div>
              <strong>Show me to members</strong>
              <span>Only mutual likes open a conversation.</span>
            </div>
            <Switch
              checked={discoverable}
              disabled={chatAccount === null}
              onCheckedChange={onDiscoverabilityChange}
              aria-label="Show my profile to discoverable members"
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
                  {chatAccount === null ? "Sign in to sync your conversations" : "Conversations sync across devices"}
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
            {chatAccount === null ? null : (
              <div className="account-sync-setting recovery-setting">
                <div className="account-sync-copy">
                  <span className="appearance-title">Account recovery</span>
                  <span className="appearance-state">Create a one-time code to reset your password.</span>
                </div>
                <Button variant="ghost" className="account-sync-action" onClick={onGenerateRecoveryCode}>
                  Generate code
                </Button>
              </div>
            )}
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
            <div className="profile-privacy-block">
              <p className="eyebrow">PRIVACY &amp; DISCOVERABILITY</p>
              <div className="member-profile-visibility">
                <div>
                  <strong>Allow people to find me by username</strong>
                  <span>When off, your permanent Chatiamu ID remains searchable.</span>
                </div>
                <Switch
                  checked={usernameSearchEnabled}
                  disabled={chatAccount === null}
                  onCheckedChange={onUsernameSearchChange}
                  aria-label="Allow people to find me by username"
                />
              </div>
            </div>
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
