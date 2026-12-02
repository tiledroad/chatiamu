import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Meet new people" },
      { name: "description", content: "Meet people who make your world feel a little closer." },
      { property: "og:title", content: "CHATIAMU | Meet new people" },
      {
        property: "og:description",
        content: "Meet people who make your world feel a little closer.",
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
