const recoveryKey = "chatiamu:module-load-recovery";
const recoveryCooldownMs = 60_000;

export function isModuleLoadError(message: string): boolean {
  return /importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|failed to load module script|loading chunk [\w-]+ failed|no factory registered for module\s+\S+/iu.test(message);
}

export function recoverModuleLoad(
  message: string,
  storage: Pick<Storage, "getItem" | "setItem">,
  reload: () => void,
  online: boolean,
  now: number = Date.now(),
): boolean {
  if (!online || !isModuleLoadError(message)) {
    return false;
  }
  try {
    const previous = storage.getItem(recoveryKey);
    if (previous !== null) {
      const lastAttempt = Number(previous);
      if (Number.isFinite(lastAttempt) && now - lastAttempt < recoveryCooldownMs) {
        return false;
      }
    }
    // Store before reloading so a persistent network failure cannot reload forever.
    storage.setItem(recoveryKey, String(now));
  } catch {
    // Without a durable guard, leave the user in control of retrying.
    return false;
  }
  reload();
  return true;
}

export function recoverBrowserModuleLoad(message: string): boolean {
  try {
    return recoverModuleLoad(message, window.sessionStorage, () => { window.location.reload(); }, navigator.onLine);
  } catch {
    return false;
  }
}

export function listenForModuleLoadErrors(
  target: Window,
  recover: (message: string) => boolean,
): () => void {
  const onError = (event: ErrorEvent): void => {
    if (recover(event.message)) {
      event.preventDefault();
    }
  };
  const onRejection = (event: PromiseRejectionEvent): void => {
    if (event.reason instanceof Error && recover(event.reason.message)) {
      event.preventDefault();
    }
  };
  const onPreloadError = (event: Event): void => {
    if ("payload" in event && event.payload instanceof Error && recover(event.payload.message)) {
      event.preventDefault();
    }
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  target.addEventListener("vite:preloadError", onPreloadError);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
    target.removeEventListener("vite:preloadError", onPreloadError);
  };
}