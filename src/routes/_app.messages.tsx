import { createFileRoute } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

const messagesSearchSchema = z.object({ chat: z.string().optional() });

export const Route = createFileRoute("/_app/messages")({
  validateSearch: zodValidator(messagesSearchSchema),
  head: () => ({
    meta: [
      { title: "CHATIAMU | Messages" },
      {
        name: "description",
        content: "Pick up your conversations with people you have met on CHATIAMU.",
      },
      { property: "og:title", content: "CHATIAMU | Messages" },
      {
        property: "og:description",
        content: "Pick up your conversations with people you have met on CHATIAMU.",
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
