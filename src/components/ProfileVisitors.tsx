import { Suspense, useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, ListFilter, LoaderCircle, RotateCw, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IdentitySearchScreen } from "@/components/IdentitySearchScreen";
import type { MutualMatchCelebration } from "@/components/MatchCelebrationScreen";
import type { IdentityMemberProfile } from "@/lib/identity";
import { viewIdentityProfile } from "@/lib/identity.functions";
import { loadProfileVisitors } from "@/lib/profile-visitors.functions";
import { filterProfileVisitors, sortProfileVisitors, visitTimeframe } from "@/lib/profile-visitors";
import type { VisitorsFilter, VisitorsOrder } from "@/lib/profile-visitors";

type VisitorsProps = {
  userId: string;
  darkMode: boolean;
  onOpenThread: (threadId: string) => void;
  onMutualMatch: (match: MutualMatchCelebration) => void;
  filter: VisitorsFilter;
  onFilterChange: (filter: VisitorsFilter) => void;
};

function VisitorsList({ userId, darkMode, onOpenThread, onMutualMatch, filter, onFilterChange }: VisitorsProps): ReactElement {
  const loadVisitors = useServerFn(loadProfileVisitors);
  const openProfile = useServerFn(viewIdentityProfile);
  const [selected, setSelected] = useState<IdentityMemberProfile | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [order, setOrder] = useState<VisitorsOrder>("newest");
  const query = useInfiniteQuery({ queryKey: ["profile-visitors", userId, order],
    queryFn: ({ pageParam }) => loadVisitors({ data: { offset: pageParam, order } }),
    initialPageParam: 0,
    getNextPageParam: (lastPage, pages) => lastPage.hasMore ? pages.length * 30 : undefined,
  });
  const pages = query.data?.pages;
  const visitors = useMemo(() => sortProfileVisitors(
    filterProfileVisitors(pages?.flatMap((page) => page.visitors) ?? [], filter), order,
  ), [pages, filter, order]);
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  // Search subsequent pages before declaring a filtered category empty.
  useEffect(() => {
    if (visitors.length === 0 && hasNextPage && !isFetching && !isError) {
      void fetchNextPage();
    }
  }, [visitors.length, hasNextPage, isFetching, isError, fetchNextPage]);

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
    <div className="visitor-filter-row">
      <div className="segmented-tabs messaging-like-tabs" role="tablist" aria-label="Visitors filter">
        {(["all", "identified", "anonymous"] satisfies Array<VisitorsFilter>).map((option) => (
          <Button key={option} variant={filter === option ? "secondary" : "ghost"} className="segment-tab"
            role="tab" aria-selected={filter === option} onClick={() => { onFilterChange(option); }}>
            {option === "all" ? "All" : option === "identified" ? "Identified" : "Anonymous"}
          </Button>
        ))}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="inbox-filter-button"
            title="Sort visitors by visit time" aria-label="Sort visitors by visit time">
            <ListFilter aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="inbox-sort-menu">
          <DropdownMenuItem onSelect={() => { setOrder("newest"); }}>Newest visitors first</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => { setOrder("oldest"); }}>Oldest visitors first</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div className="visitor-list-heading"><h2>Profile visitors</h2>
      <Button variant="ghost" size="icon" aria-label="Refresh visitors" title="Refresh visitors"
        disabled={query.isFetching} onClick={() => { void query.refetch(); }}>
        <RotateCw aria-hidden="true" className={query.isFetching ? "messaging-spinner" : ""} />
      </Button>
    </div>
    {query.isPending || (!query.isError && visitors.length === 0 && query.hasNextPage) ? <div className="conversation-empty" role="status"><LoaderCircle className="messaging-spinner" /><p>Loading visitors…</p></div>
      : query.isError ? <div className="conversation-empty" role="alert"><p>Visitors couldn’t be loaded</p><Button variant="outline" onClick={() => { void query.refetch(); }}>Try again</Button></div>
      : visitors.length === 0 ? <div className="conversation-empty" role="status"><Eye aria-hidden="true" /><p>{filter === "all" ? "No visitors yet" : filter === "identified" ? "No identified visitors yet" : "No anonymous visitors yet"}</p></div>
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
