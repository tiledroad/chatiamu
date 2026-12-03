import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/search")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Find someone" },
      {
        name: "description",
        content: "Find a CHATIAMU member by their exact username or permanent ID.",
      },
      { property: "og:title", content: "CHATIAMU | Find someone" },
      {
        property: "og:description",
        content: "Find a CHATIAMU member by their exact username or permanent ID.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EmptySearchRoute,
});

function EmptySearchRoute(): null {
  return null;
}