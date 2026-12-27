import { act } from "react";
import { expect, vi } from "vitest";
import type {
  FlashcardReviewEntity,
  FlashcardReviewState,
  ReviewFlashcardResult,
} from "@/features/flashcard-review/types";
import { testDocument } from "@/test/document";
import {
  makeReviewCard,
  makeReviewState as makeState,
} from "@/test/review-state";
import { waitForReact } from "@/test/wait-for-react";

export function makeCard(id: string): FlashcardReviewEntity {
  return makeReviewCard(id, new Date("2026-03-07T11:00:00.000Z"), {
    folderName: "Biology",
    folderPath: "Biology",
  });
}

export function makeReviewState(
  dueCount: number,
  cards: FlashcardReviewEntity[] = [],
): FlashcardReviewState {
  return makeState(cards, dueCount);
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

/** What the server answers once a grade is saved and the card is no longer due. */
export function savedReview(): ReviewFlashcardResult {
  return {
    success: true,
    scheduling: {
      ...makeCard("card-1"),
      dueAt: new Date("2099-01-01T00:00:00.000Z"),
      reviewCount: 1,
    },
  };
}

async function press(init: KeyboardEventInit) {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", init));
  });
}

/** Presses a review shortcut, an Alt (Option) chord. */
export function pressAlt(letter: string) {
  return press({
    key: letter,
    code: `Key${letter.toUpperCase()}`,
    altKey: true,
  });
}

/** Reveals the current card and grades it from the keyboard. */
export async function gradeCurrentCard(grade: "again" | "good" = "good") {
  await press({ key: "Enter" });
  await press({ key: grade === "again" ? "1" : "3" });
}

/** Waits for the card's front: rich text renders a moment after the card. */
export async function expectCurrentCard(container: Element, cardId: string) {
  await waitForReact(() =>
    expect(container.textContent).toContain(`${cardId} front`),
  );
}
