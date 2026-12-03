import { describe, expect, it } from "vitest";

import { canOpenLikedMemberChat, getLikeMemberIds } from "@/lib/likes-view";

describe("messaging likes views", () => {
  it("lists received likes separately from sent likes", () => {
    expect(getLikeMemberIds("received", ["received-member"], ["sent-member"], ["mutual-member"]))
      .toEqual(["received-member"]);
  });

  it("lists sent likes separately from received likes", () => {
    expect(getLikeMemberIds("sent", ["received-member"], ["sent-member"], ["mutual-member"]))
      .toEqual(["sent-member"]);
  });

  it("only lists mutual matches in Matched", () => {
    expect(getLikeMemberIds("matched", ["received-member"], ["sent-member"], ["mutual-member", "mutual-member"]))
      .toEqual(["mutual-member"]);
  });

  it("does not offer chat on received or sent cards", () => {
    expect(canOpenLikedMemberChat("received", "mutual-thread")).toBe(false);
    expect(canOpenLikedMemberChat("sent", "mutual-thread")).toBe(false);
  });

  it("only offers chat for a Matched card with an authorized thread", () => {
    expect(canOpenLikedMemberChat("matched", "mutual-thread")).toBe(true);
    expect(canOpenLikedMemberChat("matched", null)).toBe(false);
  });
});