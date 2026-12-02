import { describe, expect, it } from "vitest";
import { isPublicOfflinePath } from "@/lib/pwa-cache-policy";

describe("offline page privacy", () => {
  it.each([
    "/messages",
    "/messages/ren",
    "/likes",
    "/profile",
    "/api",
    "/api/session",
    "/~oauth",
    "/~oauth/callback",
  ])("excludes protected path %s", (pathname) => {
    expect(isPublicOfflinePath(pathname)).toBe(false);
  });

  it.each(["/", "/discover", "/premium"])("allows public app path %s", (pathname) => {
    expect(isPublicOfflinePath(pathname)).toBe(true);
  });

  it("does not cache an unknown route", () => {
    expect(isPublicOfflinePath("/account")).toBe(false);
  });
});