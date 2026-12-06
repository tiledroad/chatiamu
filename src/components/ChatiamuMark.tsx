import type { ReactElement } from "react";

import { cn } from "@/lib/utils";
import blackLogo from "@/assets/chatiamu-logo-black.png.asset.json";
import whiteLogo from "@/assets/chatiamu-logo-white.png.asset.json";

type ChatiamuMarkProps = {
  animated?: boolean;
  className?: string;
  onDarkSurface?: boolean;
};

export function ChatiamuMark({
  animated = false,
  className,
  onDarkSurface = false,
}: ChatiamuMarkProps): ReactElement {
  return (
    <span
      className={cn(
        "chatiamu-mark",
        animated && "chatiamu-mark-animated",
        onDarkSurface && "chatiamu-mark-on-dark",
        className,
      )}
      aria-hidden="true"
    >
      <img className="chatiamu-mark-image chatiamu-mark-image-light" src={blackLogo.url} alt="" draggable={false} />
      <img className="chatiamu-mark-image chatiamu-mark-image-dark" src={whiteLogo.url} alt="" draggable={false} />
    </span>
  );
}
