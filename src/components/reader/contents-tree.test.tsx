import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ContentsPanel } from "@/components/reader/contents-tree";
import { useZenMode } from "@/lib/editor/use-zen-mode";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function ReaderContentsZenHarness() {
  const [contentsOpen, setContentsOpen] = useState(false);
  const { isZenMode, toggleZenMode } = useZenMode();
  return (
    <div>
      <button
        type="button"
        data-contents={String(contentsOpen)}
        onClick={() => setContentsOpen((open) => !open)}
      >
        Toggle contents
      </button>
      <button
        type="button"
        data-zen={String(isZenMode)}
        onClick={toggleZenMode}
      >
        Toggle zen
      </button>
      <ContentsPanel
        id="reader-contents"
        title="Sample book"
        open={contentsOpen}
        onOpenChange={setContentsOpen}
        chrome={{
          floating: false,
          hidden: false,
          insets: { top: 0, bottom: 0 },
          onHiddenChange: () => {},
          toolbarSlot: null,
        }}
      >
        <p>Chapter 1</p>
      </ContentsPanel>
    </div>
  );
}

describe("ContentsPanel Escape layering", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("closes contents on Escape before leaving zen mode, regardless of open order", async () => {
    await act(async () => {
      root.render(<ReaderContentsZenHarness />);
    });

    const contentsButton =
      container.querySelector<HTMLButtonElement>("[data-contents]");
    const zenButton = container.querySelector<HTMLButtonElement>("[data-zen]");

    // Open contents before entering zen mode: Escape must still peel contents first.
    await act(async () => contentsButton?.click());
    await act(async () => zenButton?.click());
    expect(contentsButton?.dataset.contents).toBe("true");
    expect(zenButton?.dataset.zen).toBe("true");

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(contentsButton?.dataset.contents).toBe("false");
    expect(zenButton?.dataset.zen).toBe("true");

    await act(async () => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(zenButton?.dataset.zen).toBe("false");
  });
});
