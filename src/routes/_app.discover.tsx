import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/discover")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Discover" },
      {
        name: "description",
        content: "Explore profiles and find people who share your interests.",
      },
      { property: "og:title", content: "CHATIAMU | Discover" },
      {
        property: "og:description",
        content: "Explore profiles and find people who share your interests.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EmptySectionRoute,
});

function EmptySectionRoute(): null {
  return null;
}
