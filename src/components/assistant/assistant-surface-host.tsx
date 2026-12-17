"use client";

import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";

/** Portal the global assistant inside the currently active focus/scroll boundary.
 * @example <AssistantSurfaceHost onAttach={(focused) => focused && takeFocus()} />
 */
export function AssistantSurfaceHost({
  onAttach,
}: Readonly<{
  /** Runs once the chat moved in, with the chat control that kept focus. */
  onAttach?: (focused: HTMLElement | null) => void;
}>) {
  const workspace = useAssistantWorkspace();
  const elementRef = useRef<HTMLDivElement>(null);
  const attach = useEffectEvent((host: HTMLElement) => {
    const detach = workspace?.registerHost(host);
    const focused = document.activeElement;
    onAttach?.(
      focused instanceof HTMLElement && host.contains(focused) ? focused : null,
    );
    return detach;
  });
  useLayoutEffect(() => {
    if (elementRef.current) return attach(elementRef.current);
  }, []);
  return (
    <div
      ref={elementRef}
      className="pointer-events-none fixed inset-0 z-overlay"
    />
  );
}
