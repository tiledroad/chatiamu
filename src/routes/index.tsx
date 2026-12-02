import { useEffect, useState } from "react";
import type { SyntheticEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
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
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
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

type Conversation = {
  id: string;
  name: string;
  photo: string;
  preview: string;
  time: string;
  unread: boolean;
};

type SentMessage = {
  id: string;
  conversationId: string;
  text: string;
};

type DecisionHistory = {
  profileIndex: number;
  profileId: string;
  addedLike: boolean;
};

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

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CHATIAMU — Discover. Connect. Belong." },
      {
        name: "description",
        content: "Meet people who make your world feel a little closer.",
      },
      {
        property: "og:title",
        content: "CHATIAMU — Discover. Connect. Belong.",
      },
      {
        property: "og:description",
        content: "Meet people who make your world feel a little closer.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [activeTab, setActiveTab] = useState<TabKey>("meet");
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
  const [conversationSortOrder, setConversationSortOrder] = useState<ConversationSortOrder>("newest");
  const [messageDraft, setMessageDraft] = useState("");
  const [sentMessages, setSentMessages] = useState<Array<SentMessage>>([]);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profilePhoto, setProfilePhoto] = useState("");
  const [premiumOpen, setPremiumOpen] = useState(false);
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
    const visualViewport = window.visualViewport;
    const syncChatViewport = () => {
      document.documentElement.style.setProperty(
        "--chat-viewport-height",
        `${visualViewport?.height ?? window.innerHeight}px`,
      );
      document.documentElement.style.setProperty(
        "--chat-viewport-offset",
        `${visualViewport?.offsetTop ?? 0}px`,
      );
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
      document.documentElement.style.removeProperty("--chat-viewport-offset");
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

  function openFilters(): void {
    const wasOnMeet = activeTab === "meet";
    setActiveTab("meet");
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
    setActiveTab("messages");
    setNotice("");
  }

  function togglePinnedConversation(conversationId: string): void {
    setPinnedConversationIds((current) =>
      current.includes(conversationId)
        ? current.filter((pinnedId) => pinnedId !== conversationId)
        : [...current, conversationId],
    );
  }

  function openPremium(): void {
    setActiveTab("me");
    setFiltersOpen(false);
    setPremiumOpen(true);
    setNotice("");
  }

  function selectProfile(profileId: string): void {
    const selectedIndex = profiles.findIndex((profile) => profile.id === profileId);
    if (selectedIndex >= 0) {
      setProfileIndex(selectedIndex);
      setProfileDetailsOpen(false);
      setActiveTab("meet");
      setNotice("");
    }
  }

  function sendMessage(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const text = messageDraft.trim();
    if (text.length === 0 || activeConversationId === null) {
      return;
    }
    setSentMessages((current) => [
      ...current,
      {
        id: globalThis.crypto.randomUUID(),
        conversationId: activeConversationId,
        text,
      },
    ]);
    setMessageDraft("");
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
    setActiveTab(tab);
    setFiltersOpen(false);
    setPremiumOpen(false);
    setNotice("");
  }

  return (
    <div className={`chatiamu-shell${darkMode ? " dark" : ""}`}>
      <SiteHeader
        onFilters={openFilters}
        onBoost={openPremium}
      />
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
          <InboxScreen
            activeConversation={activeConversation}
            activeConversationId={activeConversationId}
            newLikes={incomingProfiles}
            pinnedConversationIds={pinnedConversationIds}
            sortOrder={conversationSortOrder}
            sentMessages={sentMessages}
            messageDraft={messageDraft}
            onOpenLikes={() => {
              setLikesView("received");
              setActiveTab("likes");
            }}
            onOpen={setActiveConversationId}
            onTogglePin={togglePinnedConversation}
            onSortOrderChange={setConversationSortOrder}
            onBack={() => {
              setActiveConversationId(null);
            }}
            onDraftChange={setMessageDraft}
            onSend={sendMessage}
          />
        ) : null}
        {activeTab === "me" ? (
          premiumOpen ? (
            <PremiumScreen
              onBack={() => {
                setPremiumOpen(false);
              }}
            />
          ) : (
            <ProfileScreen
              profileName={profileName}
              profileBio={profileBio}
              profilePhoto={profilePhoto}
              darkMode={darkMode}
              onDarkModeChange={setDarkMode}
              onNameChange={setProfileName}
              onBioChange={setProfileBio}
              onProfilePhotoChange={changeProfilePhoto}
              onSave={saveProfile}
              onPremium={() => {
                setPremiumOpen(true);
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
        onChange={changeTab}
        profileName={profileName}
        profilePhoto={profilePhoto}
      />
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
          <span className="brand-mark" aria-hidden="true">
            <Heart size={17} strokeWidth={2.2} />
          </span>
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
        variant="ghost"
        className={`nav-item${activeTab === "meet" ? " is-active" : ""}`}
        aria-pressed={activeTab === "meet"}
        onClick={() => {
          onChange("meet");
        }}
      >
        <span className="nav-icon-wrap">
          <Heart aria-hidden="true" fill={activeTab === "meet" ? "currentColor" : "none"} />
        </span>
        <span className="nav-label">Meet</span>
      </Button>
      <Button
        variant="ghost"
        className={`nav-item${activeTab === "discover" ? " is-active" : ""}`}
        aria-pressed={activeTab === "discover"}
        onClick={() => {
          onChange("discover");
        }}
      >
        <span className="nav-icon-wrap">
          <Compass aria-hidden="true" />
        </span>
        <span className="nav-label">Discover</span>
      </Button>
      <Button
        variant="ghost"
        className={`nav-item${activeTab === "likes" ? " is-active" : ""}`}
        aria-pressed={activeTab === "likes"}
        onClick={() => {
          onChange("likes");
        }}
      >
        <span className="nav-icon-wrap">
          <Heart aria-hidden="true" fill={activeTab === "likes" ? "currentColor" : "none"} />
        </span>
        <span className="nav-count">2</span>
        <span className="nav-label">Likes</span>
      </Button>
      <Button
        variant="ghost"
        className={`nav-item${activeTab === "messages" ? " is-active" : ""}`}
        aria-pressed={activeTab === "messages"}
        onClick={() => {
          onChange("messages");
        }}
      >
        <span className="nav-icon-wrap">
          <MessageCircle aria-hidden="true" fill={activeTab === "messages" ? "currentColor" : "none"} />
        </span>
        <span className="nav-label">Messages</span>
      </Button>
      <Button
        variant="ghost"
        className={`nav-item${activeTab === "me" ? " is-active" : ""}`}
        aria-pressed={activeTab === "me"}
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
          <img className="profile-photo" src={profile.photo} alt={`${profile.name} outdoors in the city`} />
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
              <img src={suggestion.photo} alt="" />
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
            <img src={profile.photo} alt="" />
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
              <img src={profile.photo} alt={`${profile.name}, ${profile.age}`} />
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
  sortOrder: ConversationSortOrder;
  sentMessages: Array<SentMessage>;
  messageDraft: string;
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
  sortOrder,
  sentMessages,
  messageDraft,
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
  const messagesForConversation =
    activeConversation === null
      ? []
      : sentMessages.filter((message) => message.conversationId === activeConversation.id);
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
      const firstPinned = pinnedConversationIds.includes(first.conversation.id);
      const secondPinned = pinnedConversationIds.includes(second.conversation.id);
      if (firstPinned !== secondPinned) {
        return firstPinned ? -1 : 1;
      }
      return sortOrder === "newest"
        ? first.originalPosition - second.originalPosition
        : second.originalPosition - first.originalPosition;
    })
    .map(({ conversation }) => conversation);

  return (
    <section className="content-page inbox-page" aria-labelledby="messages-title">
      <div className="inbox-layout">
        <div className={`conversation-column${activeConversation === null ? "" : " is-hidden-mobile"}`}>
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
                    <DropdownMenuRadioItem value="newest">Newest messages first</DropdownMenuRadioItem>
                    <DropdownMenuRadioItem value="oldest">Oldest messages first</DropdownMenuRadioItem>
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
                    <img key={profile.id} src={profile.photo} alt="" />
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
          <div className="conversation-list" aria-label="Recent conversations">
            {filteredConversations.length > 0 ? (
              filteredConversations.map((conversation) => {
                const isPinned = pinnedConversationIds.includes(conversation.id);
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
                      <img src={conversation.photo} alt="" />
                      <span className="conversation-copy">
                        <span className="conversation-title">
                          {conversation.name}
                          {isPinned ? <Pin className="conversation-pin-indicator" aria-label="Pinned" /> : null}
                          {conversation.unread ? <span className="unread-dot" aria-label="Unread" /> : null}
                        </span>
                        <span className="conversation-preview">{conversation.preview}</span>
                      </span>
                      <span className="conversation-time">{conversation.time}</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`conversation-pin${isPinned ? " is-pinned" : ""}`}
                      title={isPinned ? `Unpin ${conversation.name} chat` : `Pin ${conversation.name} chat`}
                      aria-label={isPinned ? `Unpin ${conversation.name} chat` : `Pin ${conversation.name} chat`}
                      aria-pressed={isPinned}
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
          <section className="chat-panel" aria-label={`Conversation with ${activeConversation.name}`}>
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
                  <p><span className="chat-presence-dot" />Connected nearby</p>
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
            <div className="chat-transcript" aria-live="polite">
              <p className="chat-date"><span>Today</span></p>
              <div className="message-bubble message-incoming">
                <span>Hey, I found a new little gallery you might like.</span>
                <span className="message-meta">2:13 PM</span>
              </div>
              <div className="message-bubble message-outgoing">
                <span>That sounds lovely. I’m always up for a new place.</span>
                <span className="message-meta">2:14 PM <CheckCheck aria-hidden="true" /></span>
              </div>
              {messagesForConversation.map((message) => (
                <div className="message-bubble message-outgoing" key={message.id}>
                  <span>{message.text}</span>
                  <span className="message-meta">Now <CheckCheck aria-hidden="true" /></span>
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
                title={messageDraft.trim().length > 0 ? "Send message" : "Voice messages are coming soon"}
                aria-label={messageDraft.trim().length > 0 ? "Send message" : "Voice messages are coming soon"}
                disabled={messageDraft.trim().length === 0}
              >
                {messageDraft.trim().length > 0 ? <Send aria-hidden="true" /> : <Mic aria-hidden="true" />}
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
  darkMode: boolean;
  onDarkModeChange: (enabled: boolean) => void;
  onNameChange: (value: string) => void;
  onBioChange: (value: string) => void;
  onProfilePhotoChange: (event: SyntheticEvent<HTMLInputElement>) => void;
  onSave: (event: SyntheticEvent<HTMLFormElement>) => void;
  onPremium: () => void;
  onFilters: () => void;
  onLikes: () => void;
  onNotice: (message: string) => void;
};

function ProfileScreen({
  profileName,
  profileBio,
  profilePhoto,
  darkMode,
  onDarkModeChange,
  onNameChange,
  onBioChange,
  onProfilePhotoChange,
  onSave,
  onPremium,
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
                  alt={profileName.trim().length > 0 ? `${profileName.trim()} profile photo` : "Your profile photo"}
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
            <p className="eyebrow" id="profile-links-title">YOUR CHATIAMU</p>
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
          <li><Heart aria-hidden="true" /> See the people who already like you</li>
          <li><Compass aria-hidden="true" /> Discover beyond your usual neighborhood</li>
          <li><BadgeCheck aria-hidden="true" /> Give your profile a little more visibility</li>
        </ul>
        <p className="premium-preview-note">Membership plans and payments are not connected in this preview.</p>
        <Button variant="brand" className="premium-return" onClick={onBack}>
          Return to your profile
        </Button>
      </div>
    </section>
  );
}