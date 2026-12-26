import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewScratchpad } from "@/components/flashcards/review/review-scratchpad";
import { ReviewScratchpadToggle } from "@/components/flashcards/review/review-scratchpad-toggle";
import { useReviewScratchpad } from "@/components/flashcards/review/use-review-scratchpad";
import { useFlashcardReviewShortcuts } from "@/features/flashcard-review/shortcuts";

function ReviewPageHarness({
  keysEnabled = true,
  inkKey = "card-1",
  onShowAnswer,
  onExit,
}: Readonly<{
  keysEnabled?: boolean;
  inkKey?: string;
  onShowAnswer: () => void;
  onExit?: () => void;
}>) {
  const scratchpad = useReviewScratchpad();
  useFlashcardReviewShortcuts({
    shortcutsSuspended: !keysEnabled || !onExit,
    revealed: false,
    hasCurrentCard: true,
    canUndoReview: false,
    exiting: false,
    isDialogOpen: false,
    onReveal: onShowAnswer,
    onEdit: () => {},
    onDelete: () => {},
    onReset: () => {},
    onUndo: () => {},
    onToggleStudyLater: () => {},
    onArchive: () => {},
    onToggleScratchpad: scratchpad.toggle,
    onGrade: () => {},
    onExit: onExit ?? (() => {}),
  });
  return (
    <div data-review-session="">
      <ReviewScratchpadToggle
        open={scratchpad.open}
        onToggle={scratchpad.toggle}
      />
      <p>What is a Taylor polynomial?</p>
      <button type="button" onClick={onShowAnswer}>
        Show answer
      </button>
      {scratchpad.open ? (
        <ReviewScratchpad
          controls={scratchpad}
          inkKey={inkKey}
          keysEnabled={keysEnabled}
        />
      ) : null}
    </div>
  );
}

function buttonNamed(name: string): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll("button")).find(
    (candidate) =>
      (candidate.getAttribute("aria-label") ?? candidate.textContent) === name,
  );
  if (!button) throw new Error(`No button named ${name}`);
  return button;
}

function question(): HTMLElement {
  const paragraph = document.querySelector("p");
  if (!paragraph) throw new Error("No question");
  return paragraph;
}

function pointer(
  type: string,
  target: Element,
  init: PointerEventInit = {},
): void {
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: 1,
        pointerId: 1,
        pointerType: "mouse",
        ...init,
      }),
    );
  });
}

/** A horizontal stroke from (20, y) to (120, y). */
function drawLine(target: Element, y: number, init: PointerEventInit = {}) {
  pointer("pointerdown", target, { clientX: 20, clientY: y, ...init });
  pointer("pointermove", target, { clientX: 70, clientY: y, ...init });
  pointer("pointermove", target, { clientX: 120, clientY: y, ...init });
  pointer("pointerup", target, { clientX: 120, clientY: y, ...init });
}

/** A vertical eraser pass at `x` across the horizontal line at `y`. */
function eraseAcross(y: number, x = 70) {
  pointer("pointerdown", question(), { clientX: x, clientY: y - 10 });
  pointer("pointermove", question(), { clientX: x, clientY: y + 10 });
  pointer("pointerup", question(), { clientX: x, clientY: y + 10 });
}

/** Switches to the eraser, crosses the line at `y`, and returns to select. */
function eraseWithKeysAcross(y: number) {
  keyDown({ key: "e", code: "KeyE" });
  eraseAcross(y);
  keyDown({ key: "v", code: "KeyV" });
}

function keyDown(init: KeyboardEventInit): void {
  act(() => {
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });
}

function pressEscape(): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
  });
  act(() => {
    document.body.dispatchEvent(event);
  });
  return event;
}

/**
 * A tap as Safari sends it: a pointer press, then a click with no pointerType.
 */
function tap(target: Element, pointerType: string) {
  pointer("pointerdown", target, { pointerType, pointerId: 4 });
  pointer("pointerup", target, { pointerType, pointerId: 4 });
  act(() => {
    target.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }),
    );
  });
}

function hasInk(): boolean {
  return !buttonNamed("Clear ink").disabled;
}

describe("ReviewScratchpad", () => {
  let container: HTMLDivElement;
  let root: Root;
  let onShowAnswer: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onShowAnswer = vi.fn();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  function renderOpen(keysEnabled = true) {
    act(() => {
      root.render(
        <ReviewPageHarness
          keysEnabled={keysEnabled}
          onShowAnswer={onShowAnswer}
        />,
      );
    });
    act(() => buttonNamed("Draw").click());
  }

  it("starts each card blank and stays open", () => {
    renderOpen();
    drawLine(question(), 40);
    expect(hasInk()).toBe(true);

    act(() => {
      root.render(
        <ReviewPageHarness inkKey="card-2" onShowAnswer={onShowAnswer} />,
      );
    });

    expect(hasInk()).toBe(false);
    expect(buttonNamed("Draw").getAttribute("aria-pressed")).toBe("true");
  });

  it("drops an in-flight eraser pass and its trail when the card changes", () => {
    let scheduledFrame: FrameRequestCallback | null = null;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      scheduledFrame = callback;
      return 1;
    });
    const cancelFrame = vi.spyOn(window, "cancelAnimationFrame");

    renderOpen();
    drawLine(question(), 40);
    keyDown({ key: "e", code: "KeyE" });
    pointer("pointerdown", question(), { clientX: 70, clientY: 30 });
    pointer("pointermove", question(), { clientX: 70, clientY: 50 });
    act(() => scheduledFrame?.(performance.now()));

    const trailPath = document.querySelector("svg svg > path:last-of-type");
    expect(trailPath?.getAttribute("d")).toMatch(/^M /);

    act(() => {
      root.render(
        <ReviewPageHarness inkKey="card-2" onShowAnswer={onShowAnswer} />,
      );
    });

    expect(cancelFrame).toHaveBeenCalled();
    expect(trailPath?.getAttribute("d")).toBe("");
    // Moving the still-held pointer from the previous card does not restart the trail.
    pointer("pointermove", question(), { clientX: 100, clientY: 50 });
    expect(trailPath?.getAttribute("d")).toBe("");
  });

  it("keeps a stroke's path mounted while the eraser fades it, then removes it on lift", () => {
    renderOpen();
    drawLine(question(), 40);
    drawLine(question(), 200);
    const pathsBefore = Array.from(document.querySelectorAll("svg svg > path"));
    const firstStrokePath = pathsBefore[0];

    keyDown({ key: "e", code: "KeyE" });
    pointer("pointerdown", question(), { clientX: 70, clientY: 30 });
    pointer("pointermove", question(), { clientX: 70, clientY: 50 });

    const pathsWhileErasing = Array.from(
      document.querySelectorAll("svg svg > path"),
    );
    expect(pathsWhileErasing[0]).toBe(firstStrokePath);

    pointer("pointerup", question(), { clientX: 70, clientY: 50 });
    expect(document.contains(firstStrokePath)).toBe(false);
  });

  it("keeps ink on the card as the page resizes, as when the assistant closes", () => {
    renderOpen();
    const session = document.querySelector("[data-review-session]");
    if (!session) throw new Error("No review page");
    let width = 600;
    vi.spyOn(session, "getBoundingClientRect").mockImplementation(
      () => new DOMRect(0, 0, width, 800),
    );
    drawLine(question(), 40);

    // The centred card, and the line with it, moves right by 200px.
    width = 1000;
    keyDown({ key: "e", code: "KeyE" });
    eraseAcross(40, 70);
    expect(hasInk()).toBe(true);
    eraseAcross(40, 270);
    expect(hasInk()).toBe(false);
  });

  it("opens from the header and closes from its toolbar", () => {
    renderOpen();
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull();
    expect(buttonNamed("Draw").getAttribute("aria-pressed")).toBe("true");
    expect(buttonNamed("Pen").getAttribute("aria-pressed")).toBe("true");
    const drawIcon = buttonNamed("Draw").querySelector("svg")?.innerHTML;
    const penIcon = buttonNamed("Pen").querySelector("svg")?.innerHTML;
    expect(drawIcon).toBeTruthy();
    expect(penIcon).toBe(drawIcon);

    act(() => buttonNamed("Close scratchpad").click());

    expect(document.querySelector('[role="toolbar"]')).toBeNull();
  });

  it("draws anywhere on the page while controls keep their clicks", () => {
    renderOpen();
    const showAnswer = buttonNamed("Show answer");

    pointer("pointerdown", showAnswer);
    pointer("pointerup", showAnswer);
    act(() => showAnswer.click());
    expect(hasInk()).toBe(false);
    expect(onShowAnswer).toHaveBeenCalledTimes(1);

    drawLine(question(), 40);
    expect(hasInk()).toBe(true);
  });

  it("leaves the Draw button when writing starts, so Space reveals instead", async () => {
    renderOpen();
    await act(async () => buttonNamed("Draw").focus());

    drawLine(question(), 40);

    expect(document.activeElement).toBe(document.body);
  });

  it("clears, undoes, and redoes ink from the keyboard", () => {
    renderOpen();
    drawLine(question(), 40);

    keyDown({ key: "c", code: "KeyC", altKey: true });
    expect(hasInk()).toBe(false);

    keyDown({ key: "z", code: "KeyZ", ctrlKey: true });
    expect(hasInk()).toBe(true);

    keyDown({ key: "Z", code: "KeyZ", ctrlKey: true, shiftKey: true });
    expect(hasInk()).toBe(false);
  });

  it("leaves the keys to an open dialog", () => {
    renderOpen(false);
    drawLine(question(), 40);

    keyDown({ key: "c", code: "KeyC", altKey: true });

    expect(hasInk()).toBe(true);
  });

  it("switches to the eraser on E and erases the stroke it crosses", () => {
    renderOpen();
    drawLine(question(), 40);
    drawLine(question(), 200);

    keyDown({ key: "e", code: "KeyE" });
    expect(buttonNamed("Eraser").getAttribute("aria-pressed")).toBe("true");

    eraseAcross(40);
    expect(hasInk()).toBe(true);
    eraseAcross(200);
    expect(hasInk()).toBe(false);

    act(() => buttonNamed("Undo ink").click());
    expect(hasInk()).toBe(true);

    keyDown({ key: "p", code: "KeyP" });
    expect(buttonNamed("Pen").getAttribute("aria-pressed")).toBe("true");
  });

  it("erases with a pen's eraser end without changing the tool", () => {
    renderOpen();
    const pen = { pointerType: "pen", pressure: 0.6 };
    drawLine(question(), 40, pen);

    drawLine(question(), 40, { ...pen, button: 5, buttons: 32 });

    expect(hasInk()).toBe(false);
    expect(buttonNamed("Pen").getAttribute("aria-pressed")).toBe("true");
  });

  it("selects ink with V and a box, then deletes just that", () => {
    renderOpen();
    drawLine(question(), 40);
    drawLine(question(), 200);

    keyDown({ key: "v", code: "KeyV" });
    pointer("pointerdown", question(), { clientX: 10, clientY: 30 });
    pointer("pointermove", question(), { clientX: 130, clientY: 50 });
    pointer("pointerup", question(), { clientX: 130, clientY: 50 });
    keyDown({ key: "Delete", code: "Delete" });

    expect(hasInk()).toBe(true);
    eraseWithKeysAcross(200);
    expect(hasInk()).toBe(false);
  });

  it("deselects ink on Esc, then closes the scratchpad before exiting review", () => {
    renderOpen();
    drawLine(question(), 40);
    keyDown({ key: "v", code: "KeyV" });
    pointer("pointerdown", question(), { clientX: 70, clientY: 40 });
    pointer("pointerup", question(), { clientX: 70, clientY: 40 });
    expect(buttonNamed("Delete selection")).toBeTruthy();

    // 1. Selection active -> Esc clears only the selection.
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(hasInk()).toBe(true);
    expect(document.querySelector('[role="toolbar"]')).toBeTruthy();

    // 2. Scratchpad open (no selection) -> Esc closes the scratchpad.
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();

    // 3. Scratchpad closed -> Esc is left for the parent review session.
    expect(pressEscape().defaultPrevented).toBe(false);
  });

  it("closes the scratchpad on Esc while using the pen or eraser, then exits review on the next Esc", () => {
    const onExit = vi.fn();
    act(() => {
      root.render(
        <ReviewPageHarness onShowAnswer={onShowAnswer} onExit={onExit} />,
      );
    });
    act(() => buttonNamed("Draw").click());
    drawLine(question(), 40);

    expect(pressEscape().defaultPrevented).toBe(true);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
    expect(onExit).not.toHaveBeenCalled();

    act(() => buttonNamed("Draw").click());
    keyDown({ key: "e", code: "KeyE" });
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(document.querySelector('[role="toolbar"]')).toBeNull();
    expect(onExit).not.toHaveBeenCalled();

    expect(pressEscape().defaultPrevented).toBe(true);
    expect(onExit).toHaveBeenCalledOnce();
  });

  it("ignores a resting palm once a pen has drawn", () => {
    renderOpen();
    const touch = { pointerType: "touch", pointerId: 2 };
    drawLine(question(), 40, touch);
    expect(hasInk()).toBe(true);

    drawLine(question(), 80, { pointerType: "pen" });
    keyDown({ key: "c", code: "KeyC", altKey: true });
    drawLine(question(), 120, touch);
    expect(hasInk()).toBe(false);

    tap(buttonNamed("Show answer"), "touch");
    expect(onShowAnswer).not.toHaveBeenCalled();
    tap(buttonNamed("Show answer"), "pen");
    expect(onShowAnswer).toHaveBeenCalledOnce();
  });

  it("keeps a stroke when a second finger lands mid-stroke", () => {
    renderOpen();
    const finger = { pointerType: "touch", pointerId: 2 };
    pointer("pointerdown", question(), { clientX: 20, clientY: 40, ...finger });
    pointer("pointerdown", question(), {
      clientX: 200,
      clientY: 200,
      pointerType: "touch",
      pointerId: 3,
    });
    pointer("pointermove", question(), {
      clientX: 120,
      clientY: 40,
      ...finger,
    });
    pointer("pointerup", question(), { clientX: 120, clientY: 40, ...finger });

    expect(hasInk()).toBe(true);
  });
});
