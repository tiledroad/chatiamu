import { describe, expect, it } from "vitest";

import {
  canDeleteForEveryone,
  canEditWithin48Hours,
  canUndoWithinFiveSeconds,
} from "@/lib/messaging";

describe("message action time limits", () => {
  const createdAt = "2026-12-01T12:00:00.000Z";
  const sentAt = Date.parse(createdAt);

  it("allows editing before the original message reaches 48 hours", () => {
    expect(canEditWithin48Hours(createdAt, sentAt + 47 * 60 * 60 * 1000 + 59 * 60 * 1000)).toBe(true);
  });

  it("blocks editing at the 48-hour boundary", () => {
    expect(canEditWithin48Hours(createdAt, sentAt + 48 * 60 * 60 * 1000)).toBe(false);
  });

  it("does not restart the edit window from an edited timestamp", () => {
    const editedAt = sentAt + 72 * 60 * 60 * 1000;
    expect(canEditWithin48Hours(createdAt, editedAt + 60 * 60 * 1000)).toBe(false);
  });

  it("allows Undo until the five-second deadline", () => {
    const undoUntil = "2026-12-03T12:00:05.000Z";
    expect(canUndoWithinFiveSeconds(undoUntil, Date.parse("2026-12-03T12:00:04.999Z"))).toBe(true);
  });

  it("blocks Undo at and after five seconds", () => {
    const undoUntil = "2026-12-03T12:00:05.000Z";
    expect(canUndoWithinFiveSeconds(undoUntil, Date.parse(undoUntil))).toBe(false);
  });

  it("allows deleting a sent message for everyone", () => {
    expect(canDeleteForEveryone("member-a", "member-a")).toBe(true);
  });

  it("does not allow deleting another member’s message for everyone", () => {
    expect(canDeleteForEveryone("member-a", "member-b")).toBe(false);
  });
});