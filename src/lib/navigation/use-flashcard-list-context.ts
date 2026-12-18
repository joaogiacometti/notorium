"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { readFlashcardList } from "./detail-page-back-link";

/** Links from overlays inherit only the active list's controls, never an arbitrary return URL. */
export function useFlashcardListContext() {
  const pathname = usePathname();
  const params = useSearchParams();
  if (pathname === "/flashcards" || pathname?.startsWith("/flashcards/")) {
    return readFlashcardList(params);
  }
}
