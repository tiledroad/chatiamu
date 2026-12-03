import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { registerPwa } from "../lib/register-pwa";
import { ChatiamuSplashScreen } from "@/components/ChatiamuSplashScreen";
import { Button } from "@/components/ui/button";
import { isModuleLoadError, recoverBrowserModuleLoad } from "@/lib/module-load-recovery";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const moduleLoadFailed = error instanceof Error && isModuleLoadError(error.message);
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
    if (error instanceof Error) {
      recoverBrowserModuleLoad(error.message);
    }
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              if (moduleLoadFailed) {
                window.location.reload();
                return;
              }
              void router.invalidate();
              reset();
            }}
          >
            {moduleLoadFailed ? "Reload page" : "Try again"}
          </Button>
          <Button asChild variant="outline">
            <Link to="/">Go home</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, interactive-widget=resizes-content",
      },
      { title: "CHATIAMU — Discover. Connect. Belong." },
      { name: "description", content: "Meet people who make your world feel a little closer." },
      { name: "author", content: "Lovable" },
      { name: "theme-color", content: "#5425A8" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "CHATIAMU" },
      { property: "og:title", content: "CHATIAMU — Discover. Connect. Belong." },
      {
        property: "og:description",
        content: "Meet people who make your world feel a little closer.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@Lovable" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&display=swap",
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/chatiamu-180.png" },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const [splashVisible, setSplashVisible] = useState(true);

  useEffect(() => {
    const onPreloadError = (event: Event) => {
      if ("payload" in event && event.payload instanceof Error && recoverBrowserModuleLoad(event.payload.message)) {
        event.preventDefault();
      }
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const splashDuration = reducedMotion ? 650 : 1900;
    const splashTimer = window.setTimeout(() => {
      setSplashVisible(false);
    }, splashDuration);
    void registerPwa();
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
      window.clearTimeout(splashTimer);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {splashVisible ? <ChatiamuSplashScreen /> : null}
    </QueryClientProvider>
  );
}
