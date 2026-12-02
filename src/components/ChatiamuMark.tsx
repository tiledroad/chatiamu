import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

type ChatiamuMarkProps = {
  animated?: boolean;
  className?: string;
  imageSource?: string;
  originalArtwork?: boolean;
};

export function ChatiamuMark({
  animated = false,
  className,
  imageSource = "/icons/chatiamu-192.png",
  originalArtwork = false,
}: ChatiamuMarkProps): ReactElement {
  return (
    <span
      className={cn(
        "chatiamu-mark",
        animated && "chatiamu-mark-animated",
        originalArtwork && "chatiamu-mark-original",
        className,
      )}
      aria-hidden="true"
    >
      <img className="chatiamu-mark-image" src={imageSource} alt="" draggable={false} />
      {animated ? (
        <>
          <span className="chatiamu-mark-dot-mask" />
          <span className="chatiamu-mark-dots">
            <span className="chatiamu-mark-dot" />
            <span className="chatiamu-mark-dot" />
            <span className="chatiamu-mark-dot" />
          </span>
        </>
      ) : null}
    </span>
  );
}
