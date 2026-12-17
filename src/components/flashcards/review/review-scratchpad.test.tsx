import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewScratchpad } from "@/components/flashcards/review/review-scratchpad";
import { ReviewScratchpadToggle } from "@/components/flashcards/review/review-scratchpad-toggle";
import { useReviewScratchpad } from "@/components/flashcards/review/use-review-scratchpad";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function ReviewPageHarness({
  keysEnabled = true,
  onShowAnswer,
}: Readonly<{ keysEnabled?: boolean; onShowAnswer: () => void }>) {
  const scratchpad = useReviewScratchpad();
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
        <ReviewScratchpad controls={scratchpad} keysEnabled={keysEnabled} />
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

/** A vertical eraser pass across the horizontal line at `y`. */
function eraseAcross(y: number) {
  pointer("pointerdown", question(), { clientX: 70, clientY: y - 10 });
  pointer("pointermove", question(), { clientX: 70, clientY: y + 10 });
  pointer("pointerup", question(), { clientX: 70, clientY: y + 10 });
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
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    onShowAnswer = vi.fn();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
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

  it("opens from the header and closes from its toolbar", () => {
    renderOpen();
    expect(document.querySelector('[role="toolbar"]')).not.toBeNull();
    expect(buttonNamed("Draw").getAttribute("aria-pressed")).toBe("true");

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

  it("leaves the Draw button when writing starts, so Space reveals instead", () => {
    renderOpen();
    buttonNamed("Draw").focus();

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

  it("clears a selection on Esc instead of leaving review", () => {
    renderOpen();
    drawLine(question(), 40);
    keyDown({ key: "v", code: "KeyV" });
    pointer("pointerdown", question(), { clientX: 70, clientY: 40 });
    pointer("pointerup", question(), { clientX: 70, clientY: 40 });
    expect(buttonNamed("Delete selection")).toBeTruthy();

    expect(pressEscape().defaultPrevented).toBe(true);
    expect(hasInk()).toBe(true);
    // With nothing selected, Esc is left to exit review.
    expect(pressEscape().defaultPrevented).toBe(false);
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
