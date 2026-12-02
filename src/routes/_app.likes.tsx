import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/likes")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Likes" },
      {
        name: "description",
        content: "See the profiles you have liked and people who have caught your eye.",
      },
      { property: "og:title", content: "CHATIAMU | Likes" },
      {
        property: "og:description",
        content: "See the profiles you have liked and people who have caught your eye.",
      },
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
