"use client";

import { useEffect } from "react";
import { isPlainEscapeKey } from "@/lib/shortcuts/escape-layer";

/**
 * Lets a press or Escape inside the book close the page's open overlays and
 * modes. The book renders in frames whose events never reach this page's
 * document, where overlays and the Escape layer stack listen.
 *
 * @example useEpubOutsidePresses(docs);
 */
export function useEpubOutsidePresses(docs: readonly Document[]): void {
  useEffect(() => {
    const press = ({ button }: PointerEvent) =>
      document.dispatchEvent(new PointerEvent("pointerdown", { button }));
    const click = ({ button }: MouseEvent) =>
      document.dispatchEvent(new MouseEvent("click", { button }));
    const keyDown = (event: KeyboardEvent) => {
      if (!isPlainEscapeKey(event)) return;
      const forwarded = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      document.dispatchEvent(forwarded);
      if (forwarded.defaultPrevented) event.preventDefault();
    };
    for (const doc of docs) {
      doc.addEventListener("pointerdown", press);
      doc.addEventListener("click", click);
      doc.addEventListener("keydown", keyDown);
    }
    return () => {
      for (const doc of docs) {
        doc.removeEventListener("pointerdown", press);
        doc.removeEventListener("click", click);
        doc.removeEventListener("keydown", keyDown);
      }
    };
  }, [docs]);
}
