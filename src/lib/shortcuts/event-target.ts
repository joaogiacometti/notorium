// Read-only rich text renders with contenteditable="false" and is not a field.
// globals.css mirrors this for the scratchpad's text cursor.
const EDITABLE_FIELDS =
  'input, textarea, select, [contenteditable]:not([contenteditable="false" i])';

export function isEditableTarget(target: EventTarget | null): boolean {
  return closestFromTarget(target, EDITABLE_FIELDS) !== null;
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

// Controls that act on a press, Enter, or Space themselves.
const ACTIVATABLE_CONTROLS =
  'a[href], button, summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="combobox"], [role="tab"]';

/**
 * Whether an event lands on a control that acts on it itself (a link,
 * button, or widget role), so page-level keys and gestures leave it alone.
 *
 * @example if (isActivatableTarget(event.target)) return;
 */
export function isActivatableTarget(target: EventTarget | null): boolean {
  return closestFromTarget(target, ACTIVATABLE_CONTROLS) !== null;
}

// What a tap on the text operates itself rather than passing to the reader.
const READER_CONTROLS = `${EDITABLE_FIELDS}, a, button, label, summary, audio, video, [role='button'], [role='link']`;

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
