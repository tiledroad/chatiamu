import type { ReactElement } from "react";

import { ChatiamuMark } from "@/components/ChatiamuMark";
import logoAsset from "@/assets/chatiamu-logo-transparent.png.asset.json";

export function ChatiamuSplashScreen(): ReactElement {
  return (
    <div className="chatiamu-splash" role="status" aria-label="Opening CHATIAMU">
      <ChatiamuMark
        animated
        className="chatiamu-splash-mark"
        imageSource={logoAsset.url}
        originalArtwork
      />
      <span className="chatiamu-splash-wordmark">CHATIAMU</span>
    </div>
  );
}
