import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/portfolio")({
  head: () => ({
    meta: [
      { title: "CHATIAMU | Portfolio" },
      { name: "description", content: "Your CHATIAMU portfolio." },
      { property: "og:title", content: "CHATIAMU | Portfolio" },
      { property: "og:description", content: "Your CHATIAMU portfolio." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: EmptyPortfolioRoute,
});

function EmptyPortfolioRoute(): null {
  return null;
}