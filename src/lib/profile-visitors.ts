export type ProfileVisitor =
  | { visitId: string; visitedAt: string; isAnonymous: true }
  | { visitId: string; visitedAt: string; isAnonymous: false; chatiamuId: string; displayName: string; avatarUrl: string | null };

export type VisitorsFilter = "all" | "identified" | "anonymous";

export type VisitorsOrder = "newest" | "oldest";

export function sortProfileVisitors(
  visitors: Array<ProfileVisitor>,
  order: VisitorsOrder,
): Array<ProfileVisitor> {
  return visitors.toSorted((first, second) => (order === "newest"
    ? second.visitedAt.localeCompare(first.visitedAt)
    : first.visitedAt.localeCompare(second.visitedAt)));
}

export function filterProfileVisitors(visitors: Array<ProfileVisitor>, filter: VisitorsFilter): Array<ProfileVisitor> {
  return visitors.filter((visitor) => filter === "all" || (filter === "anonymous" ? visitor.isAnonymous : !visitor.isAnonymous));
}

export type VisitorSource = {
  visitId: string;
  visitedAt: string;
  isAnonymous: boolean;
  chatiamuId: string | null;
  displayName: string | null;
  avatarUrl: string | null;
};

export function redactProfileVisitor(source: VisitorSource): ProfileVisitor {
  if (source.isAnonymous || source.chatiamuId === null || source.displayName === null) {
    return { visitId: source.visitId, visitedAt: source.visitedAt, isAnonymous: true };
  }
  return { visitId: source.visitId, visitedAt: source.visitedAt, isAnonymous: false,
    chatiamuId: source.chatiamuId, displayName: source.displayName, avatarUrl: source.avatarUrl };
}

export function visitTimeframe(value: string, now: number = Date.now()): string {
  const date = new Date(value);
  const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60_000));
  if (minutes < 1) { return "Just now"; }
  if (minutes < 60) { return `${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`; }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) { return `${hours} ${hours === 1 ? "hour" : "hours"} ago`; }
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) { return "Yesterday"; }
  return date.toLocaleDateString("en", { month: "short", day: "numeric" });
}