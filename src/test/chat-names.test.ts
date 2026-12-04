import { describe, expect, it } from "vitest";
import { chatContactName, matchesChatName } from "@/lib/chat-names";

describe("private chat contact names", () => {
  const contact = { customName: "Best friend", member: { display_name: "Chukwumezie", username: "chukwu" } };
  it("shows the owner's custom name", () => {
    expect(chatContactName(contact)).toBe("Best friend");
  });
  it("uses the profile name when no custom name is set", () => {
    expect(chatContactName({ ...contact, customName: null })).toBe("Chukwumezie");
  });
  it("finds chats by customised names", () => {
    expect(matchesChatName(contact, " BEST FRIEND ")).toBe(true);
  });
  it("still finds chats by original profile names", () => {
    expect(matchesChatName(contact, "Chukwumezie")).toBe(true);
  });
  it("does not search the last message body", () => {
    const withMessage = { ...contact, lastMessage: { body: "Voice message" } };
    expect(matchesChatName(withMessage, "Voice message")).toBe(false);
  });
});