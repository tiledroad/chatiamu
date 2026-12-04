import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Heart, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { loadIdentityProfile } from "@/lib/identity.functions";

export type MutualMatchCelebration = {
  threadId: string | null;
  memberName: string;
  memberChatiamuId: string | null;
  memberPhotoUrl: string | null;
};

type MatchCelebrationScreenProps = {
  match: MutualMatchCelebration;
  viewerName: string;
  viewerPhotoUrl: string | null;
  onBack: () => void;
  onChat: () => void;
};

export function MatchCelebrationScreen({
  match,
  viewerName,
  viewerPhotoUrl,
  onBack,
  onChat,
}: MatchCelebrationScreenProps): ReactElement {
  const loadProfile = useServerFn(loadIdentityProfile);
  const [resolvedMemberPhoto, setResolvedMemberPhoto] = useState<string | null>(
    match.memberPhotoUrl,
  );

  useEffect(() => {
    let active = true;
    setResolvedMemberPhoto(match.memberPhotoUrl);
    if (match.memberPhotoUrl === null && match.memberChatiamuId !== null) {
      void loadProfile({ data: { chatiamuId: match.memberChatiamuId } })
        .then((profile) => {
          if (active) {
            setResolvedMemberPhoto(profile?.avatarUrl ?? null);
          }
          return null;
        })
        .catch(() => {
          // Keep the monogram fallback if the private photo cannot be loaded.
        });
    }
    return () => {
      active = false;
    };
  }, [loadProfile, match.memberChatiamuId, match.memberPhotoUrl]);

  return (
    <section
      className="match-celebration-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-celebration-heading"
    >
      <div className="match-celebration-content">
        <h1 id="match-celebration-heading" className="match-celebration-title">
          Congratulations!
        </h1>

        <div className="match-celebration-cards">
          <figure className="match-celebration-card is-viewer">
            {viewerPhotoUrl === null ? (
              <div className="match-celebration-placeholder" aria-hidden="true">
                <UserRound />
              </div>
            ) : (
              <img src={viewerPhotoUrl} alt={viewerName} />
            )}
          </figure>
          <figure className="match-celebration-card is-member">
            {resolvedMemberPhoto === null ? (
              <div className="match-celebration-placeholder" aria-hidden="true">
                <UserRound />
              </div>
            ) : (
              <img src={resolvedMemberPhoto} alt={match.memberName} />
            )}
          </figure>
          <span className="match-celebration-emblem" aria-hidden="true">
            <Heart />
          </span>
        </div>

        <p className="match-celebration-subtitle">
          You and {match.memberName} like each other!
        </p>

        <div className="match-celebration-actions">
          <Button
            type="button"
            variant="outline"
            className="match-celebration-back"
            onClick={onBack}
          >
            Back
          </Button>
          <Button
            type="button"
            variant="brand"
            className="match-celebration-chat"
            onClick={onChat}
          >
            Let’s chat
          </Button>
        </div>
      </div>
    </section>
  );
}