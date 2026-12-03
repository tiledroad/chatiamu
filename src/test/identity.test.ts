import { describe, expect, it } from "vitest";

import {
  isValidChatiamuId,
  isValidPassword,
  normalizeChatiamuId,
  normalizeUsername,
  usernameValidationMessage,
} from "@/lib/identity";

describe("CHATIAMU identity rules", () => {
  it("normalizes usernames by trimming and ignoring case", () => {
    expect(normalizeUsername("  Mary_7  ")).toBe("mary_7");
    expect(usernameValidationMessage(" Mary ")).toBeNull();
  });

  it("rejects usernames outside the allowed characters or length", () => {
    expect(usernameValidationMessage("ma ry")).toBe("Use letters, numbers, and underscores only.");
    expect(usernameValidationMessage("ab")).toBe("Use 3–24 characters.");
    expect(usernameValidationMessage("a".repeat(25))).toBe("Use 3–24 characters.");
  });

  it("rejects reserved system names and IDs masquerading as usernames", () => {
    expect(usernameValidationMessage("ADMIN")).toBe("That username is reserved. Choose another.");
    expect(usernameValidationMessage("CHAB12345678")).toBe(
      "This username format is reserved for Chatiamu IDs.",
    );
  });

  it("accepts only 12-character IDs that contain letters and numbers", () => {
    expect(isValidChatiamuId("CHAB12345678")).toBe(true);
    expect(isValidChatiamuId(" chab12345678 ")).toBe(true);
    expect(isValidChatiamuId("CHABCDEFGHIJ")).toBe(false);
    expect(isValidChatiamuId("CHAB1234567")).toBe(false);
    expect(normalizeChatiamuId(" chab12345678 ")).toBe("CHAB12345678");
  });

  it("requires passwords to be at least eight characters", () => {
    expect(isValidPassword("1234567")).toBe(false);
    expect(isValidPassword("12345678")).toBe(true);
    expect(isValidPassword("a".repeat(129))).toBe(false);
  });
});