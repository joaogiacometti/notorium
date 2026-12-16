"use client";

import { useSyncExternalStore } from "react";

/** Tailwind's `sm` breakpoint: below it the readers are laid out for phones. */
export const PHONE_QUERY = "(max-width: 39.99rem)";

/** Whether the reader asks for reduced motion. */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Whether a CSS media query matches now, following changes. False while
 * rendering on the server.
 *
 * @example const phone = useMediaQuery("(max-width: 39.99rem)");
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
