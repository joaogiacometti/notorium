import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { settleAsyncWork } from "@/test/settle-async-work";

// Opened from code, as shortcuts, menus, and the home's quick start do.
function OpenedFromCode() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Create note
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>New note</DialogTitle>
          <input aria-label="Title" />
        </DialogContent>
      </Dialog>
    </>
  );
}

function OpenedFromTrigger() {
  return (
    <Dialog>
      <DialogTrigger>Rename</DialogTrigger>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>Rename</DialogTitle>
      </DialogContent>
    </Dialog>
  );
}

describe("Dialog focus", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  });

  function button(name: string): HTMLButtonElement {
    const found = [...document.querySelectorAll("button")].find(
      (candidate) => candidate.textContent === name,
    );
    if (!found) throw new Error(`No button "${name}"`);
    return found;
  }

  async function openAndEscape(opener: HTMLButtonElement) {
    opener.focus();
    await act(async () => opener.click());
    expect(document.activeElement).not.toBe(opener);
    await act(async () => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
      await settleAsyncWork();
    });
  }

  it("returns focus to the control that opened it without a trigger", async () => {
    await act(async () => root.render(<OpenedFromCode />));
    const opener = button("Create note");
    await openAndEscape(opener);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it("still returns focus to its trigger", async () => {
    await act(async () => root.render(<OpenedFromTrigger />));
    const trigger = button("Rename");
    await openAndEscape(trigger);
    expect(document.activeElement).toBe(trigger);
  });
});
