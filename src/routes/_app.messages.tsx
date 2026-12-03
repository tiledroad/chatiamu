import { createFileRoute } from "@tanstack/react-router";
import { zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";

const messagesSearchSchema = z.object({ chat: z.string().optional() });

export const Route = createFileRoute("/_app/messages")({
  validateSearch: zodValidator(messagesSearchSchema),
  head: () => ({
    meta: [
      { title: "CHATIAMU | Chats and Likes" },
      {
        name: "description",
        content: "Your conversations, received likes, mutual matches, and sent likes on CHATIAMU.",
      },
      { property: "og:title", content: "CHATIAMU | Chats and Likes" },
      {
        property: "og:description",
        content: "Your conversations, received likes, mutual matches, and sent likes on CHATIAMU.",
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
