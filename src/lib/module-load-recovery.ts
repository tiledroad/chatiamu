const recoveryKey = "chatiamu:module-load-recovery";
const recoveryCooldownMs = 60_000;

export function isModuleLoadError(message: string): boolean {
  return /importing a module script failed|failed to fetch dynamically imported module|error loading dynamically imported module|failed to load module script|loading chunk [\w-]+ failed/iu.test(message);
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