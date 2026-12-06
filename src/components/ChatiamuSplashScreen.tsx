import type { ReactElement } from "react";

import { ChatiamuMark } from "@/components/ChatiamuMark";

export function ChatiamuSplashScreen(): ReactElement {
  return (
    <div className="chatiamu-splash" role="status" aria-label="Opening CHATIAMU">
      <ChatiamuMark animated onDarkSurface className="chatiamu-splash-mark" />
      <span className="chatiamu-splash-wordmark">CHATIAMU</span>
    </div>
  );
}
