"use client";

import { useEffect, useState } from "react";
import {
  isInsideSelectionActions,
  type SettledSelection,
} from "@/components/reader/selection-action-bar";
import { selectionTextSchema } from "@/features/assistant/selection-explanation-contract";
import { LIMITS } from "@/lib/config/limits";

const SETTLE_DELAY_MS = 180;
const CONTEXT_CHARS = 350;

/**
 * Collapses the layout whitespace a book's markup leaves in selected text.
 * @example normalizeBookText("Call  me\n\n\n\nIshmael."); // "Call me\n\nIshmael."
 */
export function normalizeBookText(text: string): string {
  return text
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function selectedRange(doc: Document): Range | null {
  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    return null;
  }
  return selection.getRangeAt(0);
}

// Chapters render in frames; the bar sits in the top window.
function rectInTopWindow(range: Range, doc: Document): DOMRect | null {
  const rect = Array.from(range.getClientRects()).findLast(
    (item) => item.width > 0 && item.height > 0,
  );
  const frame = doc.defaultView?.frameElement;
  if (!rect || !frame) return null;
  const offset = frame.getBoundingClientRect();
  return new DOMRect(
    rect.left + offset.left,
    rect.top + offset.top,
    rect.width,
    rect.height,
  );
}

function readSettled(doc: Document): SettledSelection | null {
  const range = selectedRange(doc);
  if (!range) return null;
  const parsed = selectionTextSchema.safeParse(
    normalizeBookText(range.toString()),
  );
  const rect = rectInTopWindow(range, doc);
  if (!parsed.success || !rect) return null;
  if (parsed.data.length > LIMITS.assistantMessageMaxChars) {
    // Enough to show the limit without copying the whole selection.
    return {
      text: parsed.data.slice(0, LIMITS.assistantMessageMaxChars + 1),
      context: "",
      rect,
    };
  }
  const before = doc.createRange();
  before.selectNodeContents(doc.body);
  before.setEnd(range.startContainer, range.startOffset);
  const after = doc.createRange();
  after.selectNodeContents(doc.body);
  after.setStart(range.endContainer, range.endOffset);
  const context = [
    normalizeBookText(before.toString().slice(-CONTEXT_CHARS)),
    normalizeBookText(after.toString().slice(0, CONTEXT_CHARS)),
  ]
    .filter(Boolean)
    .join("\n[…]\n");
  return { text: parsed.data, context, rect };
}

/**
 * The text selected in the book's chapters: once it settles, for the
 * selection actions, and kept for the assistant until the reader presses on
 * the text again or leaves the chapter, since focusing the chat composer
 * must not drop it.
 *
 * @example
 * const { settled, dismiss, kept, clearKept } = useEpubSelection(docs, view);
 */
export function useEpubSelection(
  docs: readonly Document[],
  surface: EventTarget | null,
) {
  const [settled, setSettled] = useState<SettledSelection | null>(null);
  const [kept, setKept] = useState<string | null>(null);
  // A new chapter on screen means the selection is no longer what is read.
  const [keptIn, setKeptIn] = useState(docs);
  if (keptIn !== docs) {
    setKeptIn(docs);
    setKept(null);
    setSettled(null);
  }

  useEffect(() => {
    const cleanups: (() => void)[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      clearTimeout(timer);
      setSettled(null);
    };
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") clear();
    };
    const scroll = (event: Event) => {
      if (!isInsideSelectionActions(event.target)) clear();
    };

    for (const doc of docs) {
      let pressing = false;
      const read = () => {
        const range = selectedRange(doc);
        const text = range ? normalizeBookText(range.toString()) : "";
        if (text) setKept(text);
        if (isInsideSelectionActions(document.activeElement)) return;
        setSettled(readSettled(doc));
      };
      const schedule = () => {
        clearTimeout(timer);
        timer = setTimeout(read, SETTLE_DELAY_MS);
      };
      // Reading waits for the selection to settle, not every handle move.
      const selectionChange = () => {
        if (!pressing) schedule();
      };
      const pointerDown = () => {
        pressing = true;
        setKept(null);
        clear();
      };
      const pointerUp = () => {
        if (!pressing) return;
        pressing = false;
        schedule();
      };
      doc.addEventListener("selectionchange", selectionChange);
      doc.addEventListener("pointerdown", pointerDown);
      doc.addEventListener("pointerup", pointerUp);
      doc.addEventListener("pointercancel", pointerUp);
      doc.addEventListener("keydown", keyDown);
      doc.defaultView?.addEventListener("scroll", scroll, true);
      cleanups.push(() => {
        doc.removeEventListener("selectionchange", selectionChange);
        doc.removeEventListener("pointerdown", pointerDown);
        doc.removeEventListener("pointerup", pointerUp);
        doc.removeEventListener("pointercancel", pointerUp);
        doc.removeEventListener("keydown", keyDown);
        doc.defaultView?.removeEventListener("scroll", scroll, true);
      });
    }
    document.addEventListener("keydown", keyDown);
    window.addEventListener("resize", clear);
    surface?.addEventListener("scroll", scroll);
    return () => {
      clearTimeout(timer);
      for (const cleanup of cleanups) cleanup();
      document.removeEventListener("keydown", keyDown);
      window.removeEventListener("resize", clear);
      surface?.removeEventListener("scroll", scroll);
    };
  }, [docs, surface]);

  return {
    settled,
    dismiss: () => setSettled(null),
    kept,
    clearKept: () => {
      for (const doc of docs) doc.getSelection()?.removeAllRanges();
      setKept(null);
      setSettled(null);
    },
  };
}
