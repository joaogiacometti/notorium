"use client";

import { useEffect, useRef } from "react";

export function useBeforeUnload(enabled: boolean | (() => boolean)) {
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const active = typeof enabled === "function" || enabled;

  useEffect(() => {
    if (!active) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      const current = enabledRef.current;
      if (typeof current === "function" ? current() : current) {
        event.preventDefault();
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [active]);
}
