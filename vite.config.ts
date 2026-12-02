// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  vite: {
    plugins: [
      VitePWA({
        registerType: "autoUpdate",
        injectRegister: null,
        outDir: "dist/client",
        includeAssets: [
          "favicon.png",
          "icons/chatiamu-180.png",
          "icons/chatiamu-192.png",
          "icons/chatiamu-512.png",
        ],
        manifest: false,
        devOptions: { enabled: false },
        workbox: {
          navigateFallback: null,
          navigateFallbackDenylist: [/^\/~oauth(?:\/|$)/u, /^\/api(?:\/|$)/u],
          globPatterns: ["**/*.{js,css,ico,png,svg,webmanifest}"],
          runtimeCaching: [
            {
              urlPattern: ({ request, url }) =>
                request.mode === "navigate" && /^\/(?:discover|premium)?$/u.test(url.pathname),
              handler: "NetworkFirst",
              options: {
                networkTimeoutSeconds: 3,
              },
            },
            {
              urlPattern: ({ request, url }) =>
                url.origin === self.location.origin &&
                url.pathname.startsWith("/assets/") &&
                /-[A-Za-z0-9_-]{8,}\./u.test(url.pathname) &&
                (request.destination === "image" || request.destination === "font"),
              handler: "CacheFirst",
              options: {
                cacheName: "chatiamu-static-media",
                expiration: { maxEntries: 100, maxAgeSeconds: 2_592_000 },
              },
            },
          ],
        },
      }),
    ],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
