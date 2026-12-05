import { closestFromTarget } from "@/lib/shortcuts/registry";

// Finger travel before a drag counts as reading on, so a tap that wobbles
// does not hide the controls.
const DRAG_THRESHOLD_PX = 16;
// Wheel travel only adds up while it keeps coming: a trackpad at rest sends
// stray one-pixel deltas in either direction, which must not flip the controls.
const WHEEL_PAUSE_MS = 200;
const WHEEL_LINE_PX = 16;
// Open menus and panels render inside this wrapper.
export const OPEN_OVERLAY_SELECTOR = "[data-radix-popper-content-wrapper]";

interface ReadingChromeGestureOptions {
  /** Whether the controls are hidden now. */
  hidden: () => boolean;
  /** Asks for the controls to hide (true) or come back (false). */
  change: (hidden: boolean) => void;
}

function isControl(target: EventTarget | null): boolean {
  return closestFromTarget(target, "a, button, input") !== null;
}

function selectionOf(target: EventTarget | null): Selection | null {
  const owner =
    target && "ownerDocument" in target
      ? (target.ownerDocument as Document | null)
      : null;
  return (owner ?? document).getSelection();
}

/**
 * Hides the reading controls while the reader drags or wheels down the text
 * and brings them back when they go up or tap it. Both need a little travel
 * first, so a wobble does nothing. It follows the gesture, not the scroll
 * position, so jumps from the controls never hide them. Readers listen on
 * every surface the text is on, frames included. Returns the cleanup.
 *
 * @example
 * const stop = listenForReadingChromeGestures(scroller, { hidden: () => hidden, change });
 */
export function listenForReadingChromeGestures(
  surface: EventTarget,
  { hidden, change }: ReadingChromeGestureOptions,
): () => void {
  let dragStart: number | null = null;
  let tapClosesOverlay = false;
  let wheelTravel = 0;
  let wheelAt = 0;

  // A tap that closes a menu or panel does only that. Toggling the controls
  // too would hide the panel's anchor before the panel saw the tap, leaving
  // it open off screen until the controls came back.
  function handlePointerDown() {
    tapClosesOverlay = document.querySelector(OPEN_OVERLAY_SELECTOR) !== null;
  }

  function handleTouchStart(event: Event) {
    const { touches } = event as TouchEvent;
    dragStart = touches.length === 1 ? touches[0].clientY : null;
  }

  function handleTouchMove(event: Event) {
    const { touches } = event as TouchEvent;
    if (dragStart === null || touches.length !== 1) {
      dragStart = null;
      return;
    }
    const travel = dragStart - touches[0].clientY;
    if (Math.abs(travel) < DRAG_THRESHOLD_PX) return;
    dragStart = touches[0].clientY;
    change(travel > 0);
  }

  function handleWheel(event: Event) {
    const wheel = event as WheelEvent;
    if (wheel.ctrlKey || wheel.metaKey || wheel.deltaY === 0) return;
    const delta =
      wheel.deltaMode === 0 ? wheel.deltaY : wheel.deltaY * WHEEL_LINE_PX;
    const turned = Math.sign(delta) !== Math.sign(wheelTravel);
    if (turned || wheel.timeStamp - wheelAt > WHEEL_PAUSE_MS) wheelTravel = 0;
    wheelAt = wheel.timeStamp;
    wheelTravel += delta;
    if (Math.abs(wheelTravel) < DRAG_THRESHOLD_PX) return;
    wheelTravel = 0;
    change(delta > 0);
  }

  // A mouse click places a caret or starts a selection; only a tap toggles.
  function handleClick(event: Event) {
    if ("pointerType" in event && event.pointerType === "mouse") return;
    if (tapClosesOverlay) {
      tapClosesOverlay = false;
      return;
    }
    const selecting = !(selectionOf(event.target)?.isCollapsed ?? true);
    if (!isControl(event.target) && !selecting) change(!hidden());
  }

  surface.addEventListener("pointerdown", handlePointerDown, { capture: true });
  surface.addEventListener("touchstart", handleTouchStart, { passive: true });
  surface.addEventListener("touchmove", handleTouchMove, { passive: true });
  surface.addEventListener("wheel", handleWheel, { passive: true });
  surface.addEventListener("click", handleClick);
  return () => {
    surface.removeEventListener("pointerdown", handlePointerDown, {
      capture: true,
    });
    surface.removeEventListener("touchstart", handleTouchStart);
    surface.removeEventListener("touchmove", handleTouchMove);
    surface.removeEventListener("wheel", handleWheel);
    surface.removeEventListener("click", handleClick);
  };
}
