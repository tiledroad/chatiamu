import { beforeEach, describe, expect, it, vi } from "vitest";
import { isModuleLoadError, recoverModuleLoad } from "@/lib/module-load-recovery";

describe("module download recovery", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("recognizes Safari, Chromium and Firefox download failures", () => {
    for (const message of ["Importing a module script failed.", "Failed to fetch dynamically imported module: /assets/profile.js", "error loading dynamically imported module: /assets/profile.js"]) {
      expect(isModuleLoadError(message)).toBe(true);
    }
    expect(isModuleLoadError("Profile permission denied")).toBe(false);
  });

  it("reloads once for a failed module and blocks repeated reloads across pages", () => {
    const reload = vi.fn<() => void>();
    const error = "Importing a module script failed.";
    expect(recoverModuleLoad(error, sessionStorage, reload, true, 100_000)).toBe(true);
    expect(recoverModuleLoad(error, sessionStorage, reload, true, 100_001)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("allows recovery again after the cooldown", () => {
    const reload = vi.fn<() => void>();
    const error = "Importing a module script failed.";
    recoverModuleLoad(error, sessionStorage, reload, true, 100_000);
    expect(recoverModuleLoad(error, sessionStorage, reload, true, 160_000)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("does not reload offline or for unrelated errors", () => {
    const reload = vi.fn<() => void>();
    expect(recoverModuleLoad("Importing a module script failed.", sessionStorage, reload, false)).toBe(false);
    expect(recoverModuleLoad("Invalid password", sessionStorage, reload, true)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("does not risk a reload loop when storage is blocked", () => {
    const storage = { getItem: () => null, setItem: () => { throw new Error("Storage unavailable"); } };
    const reload = vi.fn<() => void>();
    expect(recoverModuleLoad("Importing a module script failed.", storage, reload, true)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});