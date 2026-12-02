import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/profile")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Your profile" },
      { name: "description", content: "Manage your CHATIAMU profile and appearance." },
      { property: "og:title", content: "CHATIAMU | Your profile" },
      { property: "og:description", content: "Manage your CHATIAMU profile and appearance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EmptySectionRoute,
});

function EmptySectionRoute(): null {
  return null;
}
