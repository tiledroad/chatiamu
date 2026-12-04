export type LikesView = "received" | "matched" | "sent";

export function getLikeMemberIds(
  view: LikesView,
  received: Array<string>,
  sent: Array<string>,
  matched: Array<string>,
): Array<string> {
  if (view === "matched") {
    return Array.from(new Set(matched));
  }
  return Array.from(new Set(view === "received" ? received : sent));
}

export function canOpenLikedMemberChat(view: LikesView, threadId: string | null): boolean {
  return view === "matched" && threadId !== null;
}

export type LikeSortOrder = "newest" | "oldest";

export function sortLikeMemberIds(
  ids: Array<string>,
  likedAtById: Record<string, string>,
  order: LikeSortOrder,
): Array<string> {
  return ids.toSorted((first, second) => {
    const firstTime = likedAtById[first];
    const secondTime = likedAtById[second];
    if (firstTime === undefined && secondTime === undefined) { return 0; }
    if (firstTime === undefined) { return 1; }
    if (secondTime === undefined) { return -1; }
    return order === "newest"
      ? secondTime.localeCompare(firstTime)
      : firstTime.localeCompare(secondTime);
  });
}