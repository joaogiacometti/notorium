import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FolderSelect } from "@/components/shared/folder-select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useFlashcardReviewShortcuts } from "@/features/flashcard-review/shortcuts";
import type { FolderOption } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function makeHandlers() {
  return {
    onReveal: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onReset: vi.fn(),
    onUndo: vi.fn(),
    onToggleStudyLater: vi.fn(),
    onArchive: vi.fn(),
    onSpeak: vi.fn(),
    onToggleScratchpad: vi.fn(),
    onGrade: vi.fn(),
    onExit: vi.fn(),
  };
}

type HarnessHandlers = ReturnType<typeof makeHandlers>;

function ReviewShortcutsHarness({
  revealed = false,
  handlers,
  children,
}: Readonly<{
  revealed?: boolean;
  handlers: HarnessHandlers;
  children?: ReactNode;
}>) {
  useFlashcardReviewShortcuts({
    shortcutsSuspended: false,
    revealed,
    hasCurrentCard: true,
    canUndoReview: true,
    isPending: false,
    isDialogOpen: false,
    ...handlers,
  });

  return <>{children}</>;
}

function makeFolderOption(name: string): FolderOption {
  const now = new Date();
  return {
    id: name.toLowerCase(),
    name,
    path: name,
    parentFolderId: null,
    userId: "user-1",
    createdAt: now,
    updatedAt: now,
  };
}

function dispatchKeyDown(
  target: EventTarget,
  init: KeyboardEventInit,
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe("useFlashcardReviewShortcuts", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    document.body.replaceChildren();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function renderHarness(
    children?: ReactNode,
    options?: { revealed?: boolean },
  ) {
    const handlers = makeHandlers();
    await act(async () => {
      root.render(
        <ReviewShortcutsHarness
          revealed={options?.revealed}
          handlers={handlers}
        >
          {children}
        </ReviewShortcutsHarness>,
      );
    });
    return handlers;
  }

  it("lets Enter on the folder picker inside an open dialog pass through instead of revealing the card", async () => {
    const handlers = await renderHarness(
      <Dialog open onOpenChange={() => {}}>
        <DialogContent>
          <DialogTitle>Create flashcard</DialogTitle>
          <FolderSelect
            value={null}
            onChange={() => {}}
            folders={[makeFolderOption("Biology")]}
          />
        </DialogContent>
      </Dialog>,
    );

    const folderTrigger = document.body.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="listbox"]',
    );
    if (!folderTrigger) throw new Error("Expected folder trigger button");

    folderTrigger.focus();
    expect(
      dispatchKeyDown(folderTrigger, { key: "Enter" }).defaultPrevented,
    ).toBe(false);
    expect(dispatchKeyDown(folderTrigger, { key: " " }).defaultPrevented).toBe(
      false,
    );
    expect(handlers.onReveal).not.toHaveBeenCalled();

    await act(async () => {
      folderTrigger.click();
    });
    expect(
      document.body.querySelector(
        'input[placeholder="Search folders by path"]',
      ),
    ).not.toBeNull();
  });

  it("ignores grading, card actions, and Escape while any external dialog or menu is open", async () => {
    const handlers = await renderHarness(
      <div role="dialog" data-state="open">
        <button type="button">Action</button>
      </div>,
      { revealed: true },
    );

    const dialogButton = container.querySelector("button");
    if (!dialogButton) throw new Error("Expected dialog button");

    for (const target of [dialogButton, document.body]) {
      for (const init of [
        { key: "Enter" },
        { key: " " },
        { key: "1", code: "Digit1" },
        { key: "e", code: "KeyE", altKey: true },
        { key: "Escape" },
      ]) {
        expect(dispatchKeyDown(target, init).defaultPrevented).toBe(false);
      }
    }

    expect(handlers.onGrade).not.toHaveBeenCalled();
    expect(handlers.onEdit).not.toHaveBeenCalled();
    expect(handlers.onExit).not.toHaveBeenCalled();
  });

  it("ignores shortcuts inside the study assistant panel while keeping them active on the card", async () => {
    const handlers = await renderHarness(
      <aside data-study-assistant>
        <div role="listbox">
          <button type="button">New chat</button>
        </div>
      </aside>,
    );

    const assistantButton = container.querySelector("button");
    if (!assistantButton) throw new Error("Expected assistant button");

    expect(
      dispatchKeyDown(assistantButton, { key: "Enter" }).defaultPrevented,
    ).toBe(false);
    expect(
      dispatchKeyDown(assistantButton, { key: "Escape" }).defaultPrevented,
    ).toBe(false);
    expect(handlers.onReveal).not.toHaveBeenCalled();
    expect(handlers.onExit).not.toHaveBeenCalled();

    expect(
      dispatchKeyDown(document.body, { key: "Enter" }).defaultPrevented,
    ).toBe(true);
    expect(handlers.onReveal).toHaveBeenCalledTimes(1);
  });

  it("keeps shortcuts active when only a tooltip is visible", async () => {
    const handlers = await renderHarness(
      <div role="tooltip">Read front aloud</div>,
    );

    expect(
      dispatchKeyDown(document.body, { key: "Enter" }).defaultPrevented,
    ).toBe(true);
    expect(handlers.onReveal).toHaveBeenCalledTimes(1);
  });

  it("lets focused review-page buttons and links own Enter and Space without blocking grade digits or Escape", async () => {
    const handlers = await renderHarness(
      <>
        <button type="button">Open review actions</button>
        <a href="/flashcards">Flashcards</a>
      </>,
      { revealed: true },
    );

    const button = container.querySelector("button");
    const link = container.querySelector("a");
    if (!button || !link) throw new Error("Expected button and link");

    expect(dispatchKeyDown(button, { key: "Enter" }).defaultPrevented).toBe(
      false,
    );
    expect(dispatchKeyDown(button, { key: " " }).defaultPrevented).toBe(false);
    expect(dispatchKeyDown(link, { key: "Enter" }).defaultPrevented).toBe(
      false,
    );
    expect(handlers.onGrade).not.toHaveBeenCalled();

    expect(
      dispatchKeyDown(button, { key: "1", code: "Digit1" }).defaultPrevented,
    ).toBe(true);
    expect(handlers.onGrade).toHaveBeenCalledWith("again");

    expect(dispatchKeyDown(button, { key: "Escape" }).defaultPrevented).toBe(
      true,
    );
    expect(handlers.onExit).toHaveBeenCalledTimes(1);
  });

  it("ignores keydown events already handled by another listener", async () => {
    const handlers = await renderHarness();

    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    event.preventDefault();
    document.dispatchEvent(event);

    expect(handlers.onExit).not.toHaveBeenCalled();
  });
});
