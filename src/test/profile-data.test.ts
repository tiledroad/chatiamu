import { describe, expect, it } from "vitest";

import { calculateProfileAge, canAddProfileMedia } from "@/lib/profile-data";

describe("dating profile media limits", () => {
  it("allows up to 10 gallery photos and blocks an eleventh", () => {
    expect(canAddProfileMedia("image", 9)).toBe(true);
    expect(canAddProfileMedia("image", 10)).toBe(false);
  });

  it("allows up to 10 gallery videos and blocks an eleventh", () => {
    expect(canAddProfileMedia("video", 9)).toBe(true);
    expect(canAddProfileMedia("video", 10)).toBe(false);
  });
});

describe("dating profile age preview", () => {
  it("shows age without exposing the full birthday", () => {
    expect(calculateProfileAge("2000-12-05", new Date("2026-12-04T12:00:00"))).toBe(25);
    expect(calculateProfileAge("2000-12-03", new Date("2026-12-04T12:00:00"))).toBe(26);
  });
});