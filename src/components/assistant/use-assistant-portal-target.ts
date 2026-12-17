"use client";

import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";

/** A stable portal node for the chat, which the workspace moves between hosts
 * (see registerPortalTarget) so the chat never remounts.
 * @example const { target, fallbackRef } = useAssistantPortalTarget(workspace.registerPortalTarget);
 */
export function useAssistantPortalTarget(
  registerTarget?: (target: HTMLElement, fallback: HTMLElement) => () => void,
) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const connect = useEffectEvent((target: HTMLElement, fallback: HTMLElement) =>
    registerTarget?.(target, fallback),
  );
  useLayoutEffect(() => {
    if (!fallbackRef.current) return;
    const element = document.createElement("div");
    const disconnect = connect(element, fallbackRef.current);
    setTarget(element);
    return () => {
      disconnect?.();
      element.remove();
    };
  }, []);
  return { target, fallbackRef };
}
