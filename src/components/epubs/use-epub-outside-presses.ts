"use client";

import { useEffect } from "react";

/**
 * Lets a press on the book close the page's open menus and panels. The book
 * renders in frames, whose presses never reach this page's document, where
 * those overlays listen for presses outside them. Some close on the press,
 * others only on the click that ends it, so both are passed on.
 *
 * @example useEpubOutsidePresses(docs);
 */
export function useEpubOutsidePresses(docs: readonly Document[]): void {
  useEffect(() => {
    const press = ({ button }: PointerEvent) =>
      document.dispatchEvent(new PointerEvent("pointerdown", { button }));
    const click = ({ button }: MouseEvent) =>
      document.dispatchEvent(new MouseEvent("click", { button }));
    for (const doc of docs) {
      doc.addEventListener("pointerdown", press);
      doc.addEventListener("click", click);
    }
    return () => {
      for (const doc of docs) {
        doc.removeEventListener("pointerdown", press);
        doc.removeEventListener("click", click);
      }
    };
  }, [docs]);
}
