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