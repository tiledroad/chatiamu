/// <reference types="vite-plugin-pwa/vanillajs" />

import { isPublicOfflinePath } from "./pwa-cache-policy";

function isLovablePreviewHost(hostname: string): boolean {
  const firstLabel = hostname.split(".")[0] ?? "";
  const previewDomains = ["lovable.app", "gpt-eng.com", "gptengineer.run"];
  const isPreviewDomain = previewDomains.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
  return isPreviewDomain && /^(?:id-preview|preview)(?:-[a-z0-9]+)?--.+$/u.test(firstLabel);
}

function isLovableDevelopmentHost(hostname: string): boolean {
  return /^project--[a-z0-9-]+-dev\.(?:lovable\.app|gpt-eng\.com|gptengineer\.run)$/u.test(
    hostname,
  );
}

function isLovableProjectHost(hostname: string): boolean {
  return (
    hostname === "lovableproject.com" ||
    hostname.endsWith(".lovableproject.com") ||
    hostname === "lovableproject-dev.com" ||
    hostname.endsWith(".lovableproject-dev.com") ||
    hostname === "beta.lovable.dev" ||
    hostname.endsWith(".beta.lovable.dev")
  );
}

async function unregisterChatiamuWorkers(): Promise<void> {
  if (!("serviceWorker" in navigator)) {
    return;
  }

  const registrations = await navigator.serviceWorker.getRegistrations().catch(() => []);
  const appRegistrations = registrations.filter((registration) => {
    const worker = registration.active ?? registration.waiting ?? registration.installing;
    if (worker === null) {
      return false;
    }
    const scriptUrl = new URL(worker.scriptURL);
    return scriptUrl.origin === window.location.origin && scriptUrl.pathname === "/sw.js";
  });
  await Promise.allSettled(appRegistrations.map((registration) => registration.unregister()));
}

async function cacheCurrentPublicPage(
  registration: ServiceWorkerRegistration | undefined,
): Promise<void> {
  const pathname = window.location.pathname;
  if (
    registration === undefined ||
    !isPublicOfflinePath(pathname) ||
    !("caches" in window)
  ) {
    return;
  }

  const cacheName = `workbox-runtime-${registration.scope}`;
  const cache = await caches.open(cacheName).catch(() => null);
  if (cache === null) {
    return;
  }

  const request = new Request(new URL(pathname, window.location.origin), {
    credentials: "same-origin",
  });
  const cachedResponse = await cache.match(request).catch(() => null);
  if (cachedResponse !== null && cachedResponse !== undefined) {
    return;
  }

  const response = await fetch(request).catch(() => null);
  if (response !== null && response.ok && response.type === "basic") {
    await cache.put(request, response).catch(() => null);
  }
}

export async function registerPwa(): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  const hostname = window.location.hostname.toLowerCase();
  const inIframe = window.self !== window.top;
  const disableRequested = new URLSearchParams(window.location.search).get("sw") === "off";
  const shouldBlockRegistration =
    !import.meta.env.PROD ||
    inIframe ||
    isLovablePreviewHost(hostname) ||
    isLovableDevelopmentHost(hostname) ||
    isLovableProjectHost(hostname) ||
    disableRequested;

  if (shouldBlockRegistration) {
    await unregisterChatiamuWorkers();
    return;
  }

  if (!("serviceWorker" in navigator)) {
    return;
  }

  const pwaModule = await import("virtual:pwa-register").catch(() => null);
  if (pwaModule !== null) {
    pwaModule.registerSW({
      immediate: true,
      onRegisteredSW: (_swScriptUrl, registration) => {
        void cacheCurrentPublicPage(registration);
      },
    });
  }
}
