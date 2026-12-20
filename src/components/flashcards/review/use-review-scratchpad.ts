"use client";

import { useState } from "react";

export type ScratchpadTool = "select" | "pen" | "eraser";

export interface ReviewScratchpadControls {
  open: boolean;
  tool: ScratchpadTool;
  /**
   * A pen has drawn this session. From then on touch is a resting palm, so it
   * neither draws nor taps controls.
   */
  penSeen: boolean;
  toggle: () => void;
  close: () => void;
  setTool: (tool: ScratchpadTool) => void;
  markPenSeen: () => void;
}

/**
 * Session-wide scratchpad state: whether it is open, the tool, and palm
 * rejection. The ink itself belongs to each card and is never saved.
 *
 * @example const scratchpad = useReviewScratchpad();
 */
export function useReviewScratchpad(): ReviewScratchpadControls {
  const [open, setOpen] = useState(false);
  const [tool, setTool] = useState<ScratchpadTool>("pen");
  const [penSeen, setPenSeen] = useState(false);

  return {
    open,
    tool,
    penSeen,
    toggle: () => setOpen((current) => !current),
    close: () => setOpen(false),
    setTool,
    markPenSeen: () => setPenSeen(true),
  };
}
