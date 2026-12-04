import { describe, expect, it } from "vitest";
import { filterProfileVisitors, redactProfileVisitor, sortProfileVisitors, visitTimeframe } from "@/lib/profile-visitors";

const visitor = { visitId: "visit-1", visitedAt: "2026-12-04T06:00:00Z", isAnonymous: false,
  chatiamuId: "CHAB12345678", displayName: "Jane Doe", avatarUrl: "https://example.com/private-photo" };

describe("visitor category filters", () => {
  const identified = redactProfileVisitor(visitor);
  const anonymous = redactProfileVisitor({ ...visitor, visitId: "anonymous-visit", isAnonymous: true });
  const mixed = [anonymous, identified];

  it("All preserves both identified and anonymous visits in their original order", () => {
    expect(filterProfileVisitors(mixed, "all")).toEqual([anonymous, identified]);
  });
  it("Identified includes only identified visits", () => {
    expect(filterProfileVisitors(mixed, "identified")).toEqual([identified]);
  });
  it("Anonymous includes only redacted anonymous visits", () => {
    expect(filterProfileVisitors(mixed, "anonymous")).toEqual([
      { visitId: "anonymous-visit", visitedAt: "2026-12-04T06:00:00Z", isAnonymous: true },
    ]);
  });
});

describe("profile visitor privacy", () => {
  it("returns profile name and main photo for a normal visitor", () => {
    expect(redactProfileVisitor(visitor)).toEqual(visitor);
  });
  it("removes every identifying field for an anonymous visit", () => {
    expect(redactProfileVisitor({ ...visitor, isAnonymous: true })).toEqual({
      visitId: "visit-1", visitedAt: "2026-12-04T06:00:00Z", isAnonymous: true,
    });
  });
  it("uses the historical visit flag independently of current preferences", () => {
    const anonymousVisit = { ...visitor, isAnonymous: true };
    const identifiedVisit = { ...visitor, visitId: "visit-2", isAnonymous: false };
    expect(redactProfileVisitor(anonymousVisit).isAnonymous).toBe(true);
    expect(redactProfileVisitor(identifiedVisit).isAnonymous).toBe(false);
  });
  it("fails closed when a normal visitor identity is incomplete", () => {
    expect(redactProfileVisitor({ ...visitor, chatiamuId: null })).toEqual({
      visitId: "visit-1", visitedAt: "2026-12-04T06:00:00Z", isAnonymous: true,
    });
  });
  it("shows visible visit timeframes", () => {
    const now = Date.parse("2026-12-04T06:05:00Z");
    expect(visitTimeframe("2026-12-04T06:00:00Z", now)).toBe("5 minutes ago");
    expect(visitTimeframe("2026-12-04T04:05:00Z", now)).toBe("2 hours ago");
    expect(visitTimeframe("2026-12-03T05:00:00Z", now)).toBe("Yesterday");
  });
});

describe("visitor ordering", () => {
  const older = redactProfileVisitor({ ...visitor, visitId: "older-visit", visitedAt: "2026-12-01T06:00:00Z" });
  const newer = redactProfileVisitor({ ...visitor, visitId: "newer-visit", visitedAt: "2026-12-04T06:00:00Z" });
  const anonymous = redactProfileVisitor({ ...visitor, visitId: "anonymous-visit", visitedAt: "2026-12-03T06:00:00Z", isAnonymous: true });

  it("shows the newest visit first", () => {
    expect(sortProfileVisitors([older, newer], "newest").map((item) => item.visitId))
      .toEqual(["newer-visit", "older-visit"]);
  });

  it("shows the oldest visit first", () => {
    expect(sortProfileVisitors([newer, older], "oldest").map((item) => item.visitId))
      .toEqual(["older-visit", "newer-visit"]);
  });

  it("keeps anonymous visits redacted after sorting", () => {
    expect(sortProfileVisitors([older, anonymous], "newest")).toEqual([anonymous, older]);
  });
});