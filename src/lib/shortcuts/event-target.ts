export function isEditableTarget(target: EventTarget | null): boolean {
  return (
    closestFromTarget(target, "input, textarea, select, [contenteditable]") !==
    null
  );
}

/**
 * The nearest element matching `selector` at or above an event's target.
 * Works for nodes inside frames too, such as a book's chapters, which are
 * not this window's `Element`.
 *
 * @example closestFromTarget(event.target, "a, button");
 */
export function closestFromTarget(
  target: EventTarget | null,
  selector: string,
): Element | null {
  if (!target || !("nodeType" in target)) return null;
  const node = target as Node;
  const element =
    node.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : node.parentElement;
  return element?.closest(selector) ?? null;
}

// What a tap on the text operates itself rather than passing to the reader.
const READER_CONTROLS =
  "a, button, input, select, textarea, label, summary, audio, video, [contenteditable], [role='button'], [role='link']";

/**
 * Whether a tap on the reading surface lands on something that acts on it
 * (a link, button, field, or media control), inside a book's frame included.
 *
 * @example if (isReaderControl(event.target)) return;
 */
export function isReaderControl(target: EventTarget | null): boolean {
  return closestFromTarget(target, READER_CONTROLS) !== null;
}

/**
 * Whether the document an event happened in, a book's frame included, has
 * text selected.
 *
 * @example if (hasSelectionAt(event.target)) return;
 */
export function hasSelectionAt(target: EventTarget | null): boolean {
  const owner =
    target && "ownerDocument" in target
      ? (target.ownerDocument as Document | null)
      : null;
  return !((owner ?? document).getSelection()?.isCollapsed ?? true);
}
