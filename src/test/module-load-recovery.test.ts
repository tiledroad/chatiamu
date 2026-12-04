import { beforeEach, describe, expect, it, vi } from "vitest";
import { getModuleLoadErrorMessage, isModuleLoadError, listenForModuleLoadErrors, recoverModuleLoad } from "@/lib/module-load-recovery";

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

  it("recovers a missing module factory with the same reload-loop guard", () => {
    const message = "No factory registered for module src/components/ui/button.tsx";
    const reload = vi.fn<() => void>();
    expect(isModuleLoadError(message)).toBe(true);
    expect(recoverModuleLoad(message, sessionStorage, reload, true, 100_000)).toBe(true);
    expect(recoverModuleLoad(message, sessionStorage, reload, true, 100_001)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("handles runtime and rejected live-update errors and removes its listeners", () => {
    const recover = vi.fn<(message: string) => boolean>().mockReturnValue(true);
    const stop = listenForModuleLoadErrors(window, recover);
    const message = "No factory registered for module src/components/ui/button.tsx";
    const error = new ErrorEvent("error", { message, cancelable: true });
    window.dispatchEvent(error);
    expect(recover).toHaveBeenLastCalledWith(message);
    expect(error.defaultPrevented).toBe(true);

    const rejection = new Event("unhandledrejection", { cancelable: true });
    Object.defineProperty(rejection, "reason", { value: new Error(message) });
    window.dispatchEvent(rejection);
    expect(recover).toHaveBeenCalledTimes(2);
    expect(rejection.defaultPrevented).toBe(true);
    stop();
    window.dispatchEvent(new ErrorEvent("error", { message, cancelable: true }));
    expect(recover).toHaveBeenCalledTimes(2);
  });

  it("recognizes module errors without the local Error prototype", () => {
    const otherError = new TypeError("Importing a module script failed.");
    Object.setPrototypeOf(otherError, null);
    expect(otherError instanceof Error).toBe(false);
    expect(getModuleLoadErrorMessage(otherError)).toBe("Importing a module script failed.");
  });

  it("recovers serialized and string rejection reasons", () => {
    const recover = vi.fn<(message: string) => boolean>().mockReturnValue(true);
    const stop = listenForModuleLoadErrors(window, recover);
    const message = "Importing a module script failed.";
    for (const reason of [message, { message }, { message: 123 }, null]) {
      const event = new Event("unhandledrejection", { cancelable: true });
      Object.defineProperty(event, "reason", { value: reason });
      window.dispatchEvent(event);
    }
    expect(recover).toHaveBeenCalledTimes(2);
    expect(recover).toHaveBeenLastCalledWith(message);
    stop();
  });

  it("recovers a serialized preload failure", () => {
    const recover = vi.fn<(message: string) => boolean>().mockReturnValue(true);
    const stop = listenForModuleLoadErrors(window, recover);
    const event = new Event("vite:preloadError", { cancelable: true });
    Object.defineProperty(event, "payload", { value: { message: "Importing a module script failed." } });
    window.dispatchEvent(event);
    expect(recover).toHaveBeenCalledWith("Importing a module script failed.");
    expect(event.defaultPrevented).toBe(true);
    stop();
  });
});