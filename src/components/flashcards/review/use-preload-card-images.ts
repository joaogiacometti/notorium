"use client";

import { useEffect, useRef } from "react";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { documentNodes, type RichTextDocument } from "@/lib/editor/document";

type SessionCard = Pick<FlashcardReviewEntity, "front" | "back">;

/**
 * Downloads the images a review or exam session shows next, so they are
 * ready when they render: the current card's Back, which renders only on
 * reveal, and both faces of the next card.
 *
 * @example usePreloadCardImages(currentCard, nextCard);
 */
export function usePreloadCardImages(
  current: SessionCard | null,
  next: SessionCard | null,
) {
  // A string key keeps the effect from rerunning while the sources are equal.
  const sourceKey = JSON.stringify(
    imageSources([current?.back, next?.front, next?.back]),
  );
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

function imageSources(documents: Array<RichTextDocument | undefined>) {
  const sources = documents
    .flatMap((document) => (document ? documentNodes(document) : []))
    .map((node) => (node.type === "image" ? node.attrs?.src : null))
    .filter((src): src is string => typeof src === "string" && src !== "");
  return [...new Set(sources)];
}
