"use client";

import { useEffect, useRef } from "react";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { flashcardImageSources } from "@/features/flashcards/parts";
import { documentImageSources } from "@/lib/editor/document-content";

type SessionCard = Pick<FlashcardReviewEntity, "front" | "back" | "occlusion">;

/**
 * Downloads the images a review session shows next, so they are
 * ready when they render: the current card's Back, which renders only on
 * reveal, and both faces of the next card with its picture.
 *
 * @example usePreloadCardImages(currentCard, nextCard);
 */
export function usePreloadCardImages(
  current: SessionCard | null,
  next: SessionCard | null,
) {
  // A string key keeps the effect from rerunning while the sources are equal.
  const sourceKey = JSON.stringify([
    ...new Set([
      ...(current ? documentImageSources(current.back) : []),
      ...(next ? flashcardImageSources(next) : []),
    ]),
  ]);
  // Holding the elements until the next set replaces them keeps the images
  // in the browser's memory cache until the card that shows them renders.
  const preloaded = useRef<HTMLImageElement[]>([]);
  useEffect(() => {
    preloaded.current = (JSON.parse(sourceKey) as string[]).map((src) => {
      const image = new Image();
      image.src = src;
      return image;
    });
  }, [sourceKey]);
}
