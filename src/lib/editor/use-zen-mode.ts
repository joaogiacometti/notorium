"use client";

import { useState } from "react";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";

export interface ZenModeState {
  isZenMode: boolean;
  toggleZenMode: () => void;
}

/**
 * Tracks the distraction-free zen mode for document detail pages and exits it
 * on Escape after any inner selection, panel, or overlay has been dismissed.
 *
 * @example
 * const { isZenMode, toggleZenMode } = useZenMode();
 */
export function useZenMode(): ZenModeState {
  const [isZenMode, setIsZenMode] = useState(false);

  useEscapeLayer({
    enabled: isZenMode,
    tier: "view",
    onEscape: () => setIsZenMode(false),
  });

  return {
    isZenMode,
    toggleZenMode: () => setIsZenMode((current) => !current),
  };
}
