import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";
import type { FolderEntity, FolderOption } from "@/features/folders/types";

// tw-animate-css adds these to the theme's animations, so a later
// `animate-none` replaces a primitive's `animate-in` or `animate-out`
// instead of both reaching CSS, where the stylesheet order picks one.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      animate: [
        "in",
        "out",
        "accordion-down",
        "accordion-up",
        "collapsible-down",
        "collapsible-up",
        "caret-blink",
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Deduplicates an array using Set semantics.
 * Note: Uses reference equality for object comparison — suitable for primitives (strings, numbers).
 */
export function uniqueItems<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

export function isFolderOption(
  folder: FolderEntity | FolderOption,
): folder is FolderOption {
  return "path" in folder && typeof folder.path === "string";
}
