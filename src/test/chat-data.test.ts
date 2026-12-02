import { describe, expect, it } from "vitest";

import { compareConversationOrder } from "@/lib/chat-data";

describe("saved chat ordering", () => {
  const olderChat = {
    isPinned: false,
    lastMessageAt: "2026-12-02T14:00:00.000Z",
    fallbackOrder: 1,
  };
  const newerChat = {
    isPinned: false,
    lastMessageAt: "2026-12-02T15:00:00.000Z",
    fallbackOrder: 0,
  };

  it("puts the latest message first in newest order", () => {
    expect(compareConversationOrder(newerChat, olderChat, "newest")).toBeLessThan(0);
  });

  it("puts the earliest message first in oldest order", () => {
    expect(compareConversationOrder(olderChat, newerChat, "oldest")).toBeLessThan(0);
  });

  it("keeps pinned conversations above unpinned conversations", () => {
    expect(
      compareConversationOrder({ ...olderChat, isPinned: true }, newerChat, "newest"),
    ).toBeLessThan(0);
  });
});