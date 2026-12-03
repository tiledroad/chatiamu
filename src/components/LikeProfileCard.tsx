import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Heart, MessageCircle, UserRound } from "lucide-react";

import { Button } from "@/components/ui/button";
import { loadIdentityProfile } from "@/lib/identity.functions";
import { canOpenLikedMemberChat } from "@/lib/likes-view";
import type { LikesView } from "@/lib/likes-view";
import type { MemberProfile } from "@/lib/messaging";

type LikeProfileCardProps = {
  member: MemberProfile;
  view: LikesView;
  threadId: string | null;
  working: boolean;
  alreadyLiked: boolean;
  onLike: () => void;
  onOpenThread: (threadId: string) => void;
};

export function LikeProfileCard({
  member, view, threadId, working, alreadyLiked, onLike, onOpenThread,
}: LikeProfileCardProps): ReactElement {
  const loadProfile = useServerFn(loadIdentityProfile);
  const [photo, setPhoto] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setPhoto(null);
    if (member.avatar_path !== null) {
      void loadProfile({ data: { chatiamuId: member.chatiamu_id } }).then((profile) => {
        if (active) {
          setPhoto(profile?.avatarUrl ?? null);
        }
        return null;
      }).catch(() => {
        // A private or unavailable photo keeps the member's fallback visible.
      });
    }
    return () => { active = false; };
  }, [loadProfile, member.avatar_path, member.chatiamu_id]);

  const canChat = canOpenLikedMemberChat(view, threadId);
  return (
    <article className={`like-profile-card${photo === null ? " has-no-photo" : ""}`}>
      {photo === null ? (
        <div className="like-profile-placeholder" aria-hidden="true"><UserRound /></div>
      ) : <img src={photo} alt={member.display_name} loading="lazy" />}
      <div className="like-profile-scrim" />
      <div className="like-profile-details">
        <h2>{member.display_name}</h2>
        <p>@{member.username}</p>
        {member.bio.length > 0 ? <span>{member.bio}</span> : null}
      </div>
      {canChat ? (
        <Button variant="brand" size="icon" className="like-profile-action"
          aria-label={`Message ${member.display_name}`} title={`Message ${member.display_name}`}
          onClick={() => { if (threadId !== null) { onOpenThread(threadId); } }}>
          <MessageCircle aria-hidden="true" />
        </Button>
      ) : view === "received" && !alreadyLiked ? (
        <Button variant="brand" size="icon" className="like-profile-action" disabled={working}
          aria-label={`Like back ${member.display_name}`} title={`Like back ${member.display_name}`} onClick={onLike}>
          <Heart aria-hidden="true" />
        </Button>
      ) : null}
    </article>
  );
}