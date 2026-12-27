"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import { questionFront } from "@/features/flashcards/parts";
import { documentText } from "@/lib/editor/document";

/** Cards are read in English until cards or folders carry a language. */
const SPEECH_LANG = "en-US";

/**
 * Whether the current card can be read aloud: `off` when it has not opted in
 * or has no text to read, `unsupported` when the browser cannot speak.
 */
export type FrontSpeech =
  | { status: "off" }
  | { status: "unsupported" }
  | { status: "ready"; speak: () => void };

type SpeakableCard = Pick<
  FlashcardReviewEntity,
  "id" | "type" | "part" | "front" | "speakFront"
>;

/**
 * Reads the current card's front aloud with the browser's speech synthesis.
 * Speaking again restarts. Speech stops whenever the card itself changes (next
 * card, the same card back after a grade, or a saved edit) and when the session
 * unmounts, but not on reveal, so flipping mid-sentence keeps reading.
 *
 * @example
 * const speech = useFrontSpeech(currentCard);
 * if (speech.status === "ready") speech.speak();
 */
export function useFrontSpeech(card: SpeakableCard | null): FrontSpeech {
  // Null until hydrated: the server cannot know, and guessing "unsupported"
  // would flash a disabled button on browsers that can speak.
  const supported = useSyncExternalStore(
    subscribeToNothing,
    isSpeechSupported,
    () => null,
  );

  useEffect(() => {
    if (!card || !supported) return;
    return () => globalThis.speechSynthesis.cancel();
  }, [card, supported]);

  // A blank is read as "blank", never as the answer it hides.
  const text = card?.speakFront
    ? documentText(questionFront(card, card.part, false, "blank"))
    : "";
  if (!text || supported === null) return { status: "off" };
  if (!supported) return { status: "unsupported" };
  return { status: "ready", speak: () => speakEnglish(text) };
}

function subscribeToNothing() {
  return () => {};
}

function isSpeechSupported(): boolean {
  return (
    typeof globalThis.speechSynthesis?.speak === "function" &&
    typeof globalThis.SpeechSynthesisUtterance === "function"
  );
}

function speakEnglish(text: string) {
  const synth = globalThis.speechSynthesis;
  const utterance = new globalThis.SpeechSynthesisUtterance(text);
  // No explicit voice: the browser uses its normal voice for the language.
  utterance.lang = SPEECH_LANG;
  synth.cancel();
  synth.speak(utterance);
}
