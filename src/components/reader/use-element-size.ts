"use client";

import { useEffect, useState } from "react";

/**
 * An element's size, following changes. `content` leaves out padding,
 * borders, and scrollbars; `border` is the laid-out box, which a transform
 * doesn't change. Zero until the element mounts.
 *
 * @example const { height } = useElementSize(bar, "border");
 */
export function useElementSize(
  element: HTMLElement | null,
  box: "content" | "border",
): { width: number; height: number } {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (!element) {
      setSize({ width: 0, height: 0 });
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setSize(
        box === "content"
          ? {
              width: Math.floor(entry.contentRect.width),
              height: Math.floor(entry.contentRect.height),
            }
          : { width: element.offsetWidth, height: element.offsetHeight },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, box]);

  return size;
}
