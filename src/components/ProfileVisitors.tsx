import { Suspense, useState } from "react";
import type { ReactElement } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, LoaderCircle, RotateCw, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { IdentitySearchScreen } from "@/components/IdentitySearchScreen";
import type { MutualMatchCelebration } from "@/components/MatchCelebrationScreen";
import type { IdentityMemberProfile } from "@/lib/identity";
import { viewIdentityProfile } from "@/lib/identity.functions";
import { loadProfileVisitors } from "@/lib/profile-visitors.functions";
import { visitTimeframe } from "@/lib/profile-visitors";

type VisitorsProps = {
  userId: string;
  darkMode: boolean;
  onOpenThread: (threadId: string) => void;
  onMutualMatch: (match: MutualMatchCelebration) => void;
};

function VisitorsList({ userId, darkMode, onOpenThread, onMutualMatch }: VisitorsProps): ReactElement {
  const loadVisitors = useServerFn(loadProfileVisitors);
  const openProfile = useServerFn(viewIdentityProfile);
  const [selected, setSelected] = useState<IdentityMemberProfile | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const query = useInfiniteQuery({ queryKey: ["profile-visitors", userId],
    queryFn: ({ pageParam }) => loadVisitors({ data: { offset: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => lastPage.hasMore ? pages.length * 30 : undefined,
  });
  const visitors = query.data?.pages.flatMap((page) => page.visitors) ?? [];

  async function viewVisitor(chatiamuId: string): Promise<void> {
    if (opening !== null) { return; }
    setOpening(chatiamuId);
    setStatus("");
    try {
      const profile = await openProfile({ data: { chatiamuId } });
      setSelected(profile);
      if (profile === null) { setStatus("This profile is no longer available."); }
    } catch { setStatus("This profile couldn’t be opened. Please try again."); }
    finally { setOpening(null); }
  }

  return <section className="profile-visitors" aria-label="Profile visitors">
    <div className="visitor-list-heading"><h2>Profile visitors</h2>
      <Button variant="ghost" size="icon" aria-label="Refresh visitors" title="Refresh visitors"
        disabled={query.isFetching} onClick={() => { void query.refetch(); }}>
        <RotateCw aria-hidden="true" className={query.isFetching ? "messaging-spinner" : ""} />
      </Button>
    </div>
    {query.isPending ? <div className="conversation-empty" role="status"><LoaderCircle className="messaging-spinner" /><p>Loading visitors…</p></div>
      : query.isError ? <div className="conversation-empty" role="alert"><p>Visitors couldn’t be loaded</p><Button variant="outline" onClick={() => { void query.refetch(); }}>Try again</Button></div>
      : visitors.length === 0 ? <div className="conversation-empty" role="status"><Eye aria-hidden="true" /><p>No visitors yet</p></div>
      : <ul className="visitor-list">{visitors.map((visitor) => <li key={visitor.visitId} className="visitor-row">
        {visitor.isAnonymous ? <>
          <span className="visitor-avatar is-anonymous" aria-label="Anonymous visitor"><UserRound aria-hidden="true" /></span>
          <div className="visitor-copy"><span className="visitor-anonymous-name" aria-label="Anonymous visitor"><span aria-hidden="true">Private member</span></span>
            <time dateTime={visitor.visitedAt}>{visitTimeframe(visitor.visitedAt)}</time></div>
        </> : <>
          <span className="visitor-avatar">{visitor.avatarUrl === null ? <UserRound aria-hidden="true" /> : <img src={visitor.avatarUrl} alt="" />}</span>
          <div className="visitor-copy"><strong>{visitor.displayName}</strong><time dateTime={visitor.visitedAt}>{visitTimeframe(visitor.visitedAt)}</time></div>
          <Button variant="secondary" className="visitor-view" disabled={opening !== null} aria-label={`View ${visitor.displayName} profile`}
            onClick={() => { void viewVisitor(visitor.chatiamuId); }}>{opening === visitor.chatiamuId ? <LoaderCircle className="messaging-spinner" aria-hidden="true" /> : "View"}</Button>
        </>}
      </li>)}</ul>}
    {query.hasNextPage ? <Button variant="ghost" className="visitor-load-more" disabled={query.isFetchingNextPage}
      onClick={() => { void query.fetchNextPage(); }}>Load more</Button> : null}
    <p className="visitor-status" role="status">{status}</p>
    <Dialog open={selected !== null} onOpenChange={(open) => { if (!open) { setSelected(null); } }}>
      <DialogContent className={`visitor-profile-dialog${darkMode ? " dark" : ""}`} aria-describedby={undefined}>
        <DialogTitle className="sr-only">Visitor profile</DialogTitle>
        {selected === null ? null : <IdentitySearchScreen initialProfile={selected} onBack={() => { setSelected(null); }}
          onOpenThread={(threadId) => { setSelected(null); onOpenThread(threadId); }}
          onMutualMatch={(match) => { setSelected(null); onMutualMatch(match); }} />}
      </DialogContent>
    </Dialog>
  </section>;
}

export function ProfileVisitors(props: VisitorsProps): ReactElement {
  return <Suspense fallback={<div role="status">Loading visitors…</div>}><VisitorsList {...props} /></Suspense>;
}