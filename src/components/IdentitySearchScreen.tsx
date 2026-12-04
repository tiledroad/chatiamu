import { useState } from "react";
import type { ReactElement, SyntheticEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowUpRight, Copy, Heart, LoaderCircle, Search, UserRound, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { likeIdentityMemberFn } from "@/lib/messaging.functions";
import { copyToClipboard } from "@/lib/clipboard";
import type { IdentityMemberProfile } from "@/lib/identity";
import { viewIdentityProfile, searchIdentityProfile } from "@/lib/identity.functions";
import type { MutualMatchCelebration } from "@/components/MatchCelebrationScreen";

type IdentitySearchScreenProps = {
  onBack: () => void;
  onOpenThread: (threadId: string) => void;
  onMutualMatch: (match: MutualMatchCelebration) => void;
  initialProfile?: IdentityMemberProfile;
};

export function IdentitySearchScreen({
  onBack,
  onOpenThread,
  onMutualMatch,
  initialProfile,
}: IdentitySearchScreenProps): ReactElement {
  const searchMember = useServerFn(searchIdentityProfile);
  const loadMember = useServerFn(viewIdentityProfile);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<IdentityMemberProfile | null>(null);
  const [selectedMember, setSelectedMember] = useState<IdentityMemberProfile | null>(initialProfile ?? null);
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [status, setStatus] = useState("");

  async function submitSearch(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const normalizedQuery = query.trim();
    if (normalizedQuery.length < 3) {
      setStatus("Enter a username or Chatiamu ID to search.");
      return;
    }
    setLoading(true);
    setSelectedMember(null);
    setResult(null);
    setStatus("");
    try {
      const member = await searchMember({ data: { query: normalizedQuery } });
      setResult(member);
      setStatus(member === null ? "No user found. Check the username or Chatiamu ID." : "");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Search is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }

  async function openMemberProfile(member: IdentityMemberProfile): Promise<void> {
    setLoading(true);
    setStatus("");
    try {
      const profile = await loadMember({ data: { chatiamuId: member.chatiamuId } });
      setSelectedMember(profile);
      if (profile === null) {
        setStatus("This account may be unavailable or private.");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "This profile couldn’t be opened.");
    } finally {
      setLoading(false);
    }
  }

  async function handleLike(member: IdentityMemberProfile): Promise<void> {
    if (working) {
      return;
    }
    setWorking(true);
    setStatus("");
    try {
      const match = await likeIdentityMemberFn({
        data: { targetChatiamuId: member.chatiamuId },
      });
      if (match.matched && match.threadId !== null) {
        setSelectedMember({ ...member, isLiked: true, isMatched: true, matchThreadId: match.threadId });
        setResult((current) =>
          current?.chatiamuId === member.chatiamuId
            ? { ...current, isLiked: true, isMatched: true, matchThreadId: match.threadId }
            : current,
        );
        onMutualMatch({
          threadId: match.threadId,
          memberName: member.displayName,
          memberChatiamuId: member.chatiamuId,
          memberPhotoUrl: member.avatarUrl,
        });
      } else {
        setSelectedMember({ ...member, isLiked: true });
        setResult((current) =>
          current?.chatiamuId === member.chatiamuId ? { ...current, isLiked: true } : current,
        );
        setStatus(`Like sent to ${member.displayName}. A mutual like opens chat for both of you.`);
      }
    } catch {
      setStatus("This member isn’t available for a new connection right now.");
    } finally {
      setWorking(false);
    }
  }

  async function copyIdentity(value: string, label: string): Promise<void> {
    const copyResult = await copyToClipboard(value);
    setStatus(
      copyResult === "copied"
        ? `${label} copied.`
        : copyResult === "manual"
          ? `Copy the ${label.toLowerCase()} from the prompt.`
          : "Copy isn’t available on this device.",
    );
  }

  const activeProfile = selectedMember;
  return (
    <section className="content-page identity-search-page" aria-labelledby="identity-search-title">
      <div className="screen-heading identity-search-heading">
        <Button variant="ghost" size="icon" className="identity-back" onClick={onBack} aria-label="Back to Meet">
          <ArrowLeft aria-hidden="true" />
        </Button>
        <div>
          <p className="eyebrow">CHATIAMU IDENTITY</p>
          <h1 id="identity-search-title">{activeProfile === null ? "Find someone" : "Member profile"}</h1>
          <p className="screen-subtitle">
            {activeProfile === null
              ? "Look up one person by their exact username or permanent ID."
              : "The same member profile, reached by a private identity search."}
          </p>
        </div>
      </div>

      {activeProfile === null ? (
        <>
          <form className="identity-search-form" onSubmit={(event) => void submitSearch(event)}>
            <div className="identity-search-input-wrap">
              <Search aria-hidden="true" />
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.currentTarget.value);
                  setStatus("");
                }}
                placeholder="Search by username or Chatiamu ID"
                aria-label="Search by username or Chatiamu ID"
                autoComplete="off"
                spellCheck={false}
              />
              {query.length > 0 ? (
                <Button
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    setResult(null);
                    setStatus("");
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              ) : null}
            </div>
            <Button variant="brand" type="submit" disabled={loading}>
              {loading ? <LoaderCircle className="identity-search-spinner" aria-hidden="true" /> : <Search aria-hidden="true" />}
              Search
            </Button>
          </form>

          {loading ? (
            <div className="identity-search-state" role="status">
              <LoaderCircle className="identity-search-spinner" aria-hidden="true" />
              <span>Searching CHATIAMU…</span>
            </div>
          ) : result === null ? (
            <div className="identity-search-state is-empty" role={status.length > 0 ? "status" : undefined}>
              <div className="identity-search-mark" aria-hidden="true">
                <Search />
              </div>
              <strong>{status.length > 0 ? "No match this time" : "A direct way to reconnect"}</strong>
              <span>
                {status.length > 0
                  ? status
                  : "Enter a complete username or a permanent CHATIAMU ID."}
              </span>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="identity-result"
              onClick={() => void openMemberProfile(result)}
              aria-label={`Open ${result.displayName} profile`}
            >
              <MemberAvatar member={result} />
              <span className="identity-result-copy">
                <strong>{result.displayName}</strong>
                <span>{result.username === null ? "Username private" : `@${result.username}`}</span>
                <small>CHATIAMU ID · {result.chatiamuId}</small>
              </span>
              <ArrowUpRight aria-hidden="true" />
            </Button>
          )}
        </>
      ) : (
        <div className="identity-member-profile">
          {initialProfile === undefined ? <Button
            variant="ghost"
            className="identity-profile-back"
            onClick={() => {
              setSelectedMember(null);
              setStatus("");
            }}
          >
            <ArrowLeft aria-hidden="true" /> Back to search results
          </Button> : null}
          <div className="identity-profile-heading">
            <MemberAvatar member={activeProfile} large />
            <div>
              <p className="eyebrow">MEMBER</p>
              <h2>{activeProfile.displayName}</h2>
              <p className="identity-profile-username">
                {activeProfile.username === null ? "Username hidden" : `@${activeProfile.username}`}
              </p>
            </div>
          </div>
          {activeProfile.bio.length > 0 ? <p className="identity-profile-bio">{activeProfile.bio}</p> : null}
          <div className="identity-id-row">
            <div>
              <span>Permanent CHATIAMU ID</span>
              <strong>{activeProfile.chatiamuId}</strong>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Copy Chatiamu ID"
              title="Copy Chatiamu ID"
              onClick={() => void copyIdentity(activeProfile.chatiamuId, "Chatiamu ID")}
            >
              <Copy aria-hidden="true" />
            </Button>
          </div>

          <div className="identity-profile-actions">
            {activeProfile.isSelf ? (
              <span className="identity-profile-note">This is your profile.</span>
            ) : activeProfile.isMatched && activeProfile.matchThreadId !== null ? (
              <Button
                variant="brand"
                onClick={() => {
                  const threadId = activeProfile.matchThreadId;
                  if (threadId !== null) {
                    onOpenThread(threadId);
                  }
                }}
              >
                <ArrowUpRight aria-hidden="true" /> Open conversation
              </Button>
            ) : activeProfile.isLiked ? (
              <Button variant="outline" disabled>
                <Heart aria-hidden="true" fill="currentColor" /> Liked
              </Button>
            ) : activeProfile.canLike ? (
              <Button variant="brand" disabled={working} onClick={() => void handleLike(activeProfile)}>
                <Heart aria-hidden="true" /> Like to connect
              </Button>
            ) : (
              <span className="identity-profile-note">This member isn’t accepting new likes right now.</span>
            )}
          </div>
        </div>
      )}
      <p className="identity-search-status" role="status" aria-live="polite">
        {status}
      </p>
    </section>
  );
}

type MemberAvatarProps = {
  member: IdentityMemberProfile;
  large?: boolean;
};

function MemberAvatar({ member, large = false }: MemberAvatarProps): ReactElement {
  return (
    <span className={`identity-avatar${large ? " is-large" : ""}`} aria-hidden="true">
      {member.avatarUrl === null ? (
        <UserRound aria-hidden="true" />
      ) : (
        <img src={member.avatarUrl} alt="" />
      )}
    </span>
  );
}