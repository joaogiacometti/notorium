import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function dispatchEscape(
  target: EventTarget = document,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function LayeredHarness({ log }: Readonly<{ log: string[] }>) {
  const [selection, setSelection] = useState(true);
  const [mode, setMode] = useState(true);
  const [view, setView] = useState(true);

  // Register view last to verify tier priority beats activation order.
  useEscapeLayer({
    enabled: selection,
    tier: "selection",
    onEscape: () => {
      log.push("selection");
      setSelection(false);
    },
  });
  useEscapeLayer({
    enabled: mode,
    tier: "mode",
    onEscape: () => {
      log.push("mode");
      setMode(false);
    },
  });
  useEscapeLayer({
    enabled: view,
    tier: "view",
    onEscape: () => {
      log.push("view");
      setView(false);
    },
  });

  return (
    <output data-state={`${selection},${mode},${view}`}>
      {`${selection},${mode},${view}`}
    </output>
  );
}

function SameTierHarness({
  secondOpen,
  log,
}: Readonly<{ secondOpen: boolean; log: string[] }>) {
  useEscapeLayer({
    enabled: true,
    tier: "mode",
    onEscape: () => {
      log.push("first");
    },
  });
  useEscapeLayer({
    enabled: secondOpen,
    tier: "mode",
    onEscape: () => {
      log.push("second");
    },
  });
  return null;
}

function GuardedHarness({
  overlay,
  onEscape,
}: Readonly<{ overlay?: boolean; onEscape: () => void }>) {
  useEscapeLayer({
    enabled: true,
    tier: "mode",
    onEscape,
  });
  return overlay ? (
    <div role="dialog" data-state="open">
      Overlay
    </div>
  ) : null;
}

function EditableHarness({ onEscape }: Readonly<{ onEscape: () => void }>) {
  useEscapeLayer({
    enabled: true,
    tier: "selection",
    ignoreEditable: true,
    onEscape,
  });
  return (
    <div>
      <input aria-label="Search" />
      <button type="button">Action</button>
    </div>
  );
}

describe("useEscapeLayer", () => {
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

  it("peels selection, then mode, then view regardless of registration order", async () => {
    const log: string[] = [];

    await act(async () => {
      root.render(<LayeredHarness log={log} />);
    });

    await act(async () => {
      expect(dispatchEscape().defaultPrevented).toBe(true);
    });
    expect(log).toEqual(["selection"]);

    await act(async () => {
      expect(dispatchEscape().defaultPrevented).toBe(true);
    });
    expect(log).toEqual(["selection", "mode"]);

    await act(async () => {
      expect(dispatchEscape().defaultPrevented).toBe(true);
    });
    expect(log).toEqual(["selection", "mode", "view"]);

    await act(async () => {
      expect(dispatchEscape().defaultPrevented).toBe(false);
    });
  });

  it("unwinds same-tier layers in strict LIFO order", async () => {
    const log: string[] = [];

    await act(async () => {
      root.render(<SameTierHarness secondOpen={false} log={log} />);
    });
    await act(async () => {
      root.render(<SameTierHarness secondOpen={true} log={log} />);
    });

    dispatchEscape();
    expect(log).toEqual(["second"]);

    await act(async () => {
      root.render(<SameTierHarness secondOpen={false} log={log} />);
    });

    dispatchEscape();
    expect(log).toEqual(["second", "first"]);
  });

  it("ignores repeated, modified, already-handled, and overlay Escape events", async () => {
    const onEscape = vi.fn();

    await act(async () => {
      root.render(<GuardedHarness onEscape={onEscape} />);
    });

    expect(dispatchEscape(document, { repeat: true }).defaultPrevented).toBe(
      false,
    );
    expect(dispatchEscape(document, { ctrlKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(dispatchEscape(document, { altKey: true }).defaultPrevented).toBe(
      false,
    );
    expect(dispatchEscape(document, { metaKey: true }).defaultPrevented).toBe(
      false,
    );

    const handled = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    handled.preventDefault();
    document.dispatchEvent(handled);
    expect(onEscape).not.toHaveBeenCalled();

    await act(async () => {
      root.render(<GuardedHarness overlay onEscape={onEscape} />);
    });
    expect(dispatchEscape().defaultPrevented).toBe(false);
    expect(onEscape).not.toHaveBeenCalled();
  });

  it("respects ignoreEditable for inputs while still firing from non-editable elements", async () => {
    const onEscape = vi.fn();

    await act(async () => {
      root.render(<EditableHarness onEscape={onEscape} />);
    });

    const input = container.querySelector("input");
    const button = container.querySelector("button");
    if (!input || !button) throw new Error("Expected input and button");

    expect(dispatchEscape(input).defaultPrevented).toBe(false);
    expect(onEscape).not.toHaveBeenCalled();

    expect(dispatchEscape(button).defaultPrevented).toBe(true);
    expect(onEscape).toHaveBeenCalledTimes(1);
  });
});
