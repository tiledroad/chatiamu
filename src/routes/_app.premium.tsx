import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/premium")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Premium preview" },
      { name: "description", content: "Explore the CHATIAMU Premium experience." },
      { property: "og:title", content: "CHATIAMU | Premium preview" },
      { property: "og:description", content: "Explore the CHATIAMU Premium experience." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EmptySectionRoute,
});

function EmptySectionRoute(): null {
  return null;
}
