import { vi } from "vitest";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
} from "@/features/flashcard-review/types";
import { getDefaultFsrsWeights } from "@/features/flashcards/fsrs";
import { testDocument } from "@/test/document";

const scheduler = {
  desiredRetention: 0.9,
  weights: getDefaultFsrsWeights(),
};

export function makeCard(id: string): FlashcardReviewEntity {
  return {
    id,
    front: testDocument(`<p>${id} front</p>`),
    back: testDocument(`<p>${id} back</p>`),
    state: "new",
    dueAt: new Date("2026-03-07T11:00:00.000Z"),
    stability: null,
    stabilityFast: null,
    difficulty: null,
    intervalDays: 0,
    learningStep: null,
    lastReviewedAt: null,
    reviewCount: 0,
    lapseCount: 0,
    studyLaterAt: null,
    speakFront: false,
    folderId: "deck-1",
    folderName: "Biology",
    folderPath: "Biology",
  };
}

export function makeReviewState(
  dueCount: number,
  cards: FlashcardReviewEntity[] = [],
): FlashcardReviewState {
  return {
    cards,
    summary: {
      dueCount,
      totalCount: Math.max(dueCount, cards.length),
    },
    scheduler,
  };
}

export function createDeferred<T>() {
  let resolvePromise: (value: T) => void = () => {};
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });

  return {
    promise,
    resolve: resolvePromise,
  };
}

/** A card with one image on each face, at `/<id>-front.webp` and `/<id>-back.webp`. */
export function makeCardWithImages(id: string): FlashcardReviewEntity {
  return {
    ...makeCard(id),
    front: testDocument(`<p>${id} front</p><img src="/${id}-front.webp">`),
    back: testDocument(`<p>${id} back</p><img src="/${id}-back.webp">`),
  };
}

/**
 * Replaces the browser's `Image` constructor with a fake that records the
 * image downloads a session starts, and returns that record. Undo with
 * `vi.unstubAllGlobals()`.
 */
export function installFakePreloadImage(): string[] {
  const requested: string[] = [];
  vi.stubGlobal(
    "Image",
    class FakePreloadImage {
      set src(value: string) {
        requested.push(value);
      }
    },
  );
  return requested;
}
