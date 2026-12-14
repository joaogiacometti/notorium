import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listenForReadingChromeGestures } from "@/components/reader/reading-chrome-gestures";
import { usePageTurnTaps } from "@/components/reader/use-page-turn-taps";

// jsdom lays nothing out, so the reading area is given a size.
function sized<T extends Element>(element: T, left: number, width: number): T {
  element.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: left, y: 0, width, height: 600 });
  return element;
}

function Harness({
  area,
  frames,
  rtl,
  onTurn,
}: Readonly<{
  area: HTMLElement;
  frames?: readonly Document[];
  rtl?: boolean;
  onTurn: (direction: 1 | -1) => void;
}>) {
  usePageTurnTaps({ area, frames, rtl, onTurn });
  return null;
}

describe("usePageTurnTaps", () => {
  let root: Root;
  let area: HTMLDivElement;
  let turns: Array<1 | -1>;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    turns = [];
    area = sized(document.createElement("div"), 0, 800);
    area.innerHTML = `<p>Call me Ishmael.</p><a href="#n1">1</a><details><summary>Answer</summary></details>`;
    document.body.append(area);
    root = createRoot(document.createElement("div"));
  });

  afterEach(() => {
    act(() => root.unmount());
    document.body.replaceChildren();
  });

  function mount(
    options: { frames?: readonly Document[]; rtl?: boolean } = {},
  ) {
    act(() => {
      root.render(
        <Harness
          area={area}
          {...options}
          onTurn={(direction) => turns.push(direction)}
        />,
      );
    });
  }

  function tap(
    target: Element,
    clientX: number,
    pointerType = "touch",
  ): MouseEvent {
    const view = target.ownerDocument.defaultView;
    target.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, pointerType }),
    );
    const click = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      clientX,
      view,
    });
    act(() => {
      target.dispatchEvent(click);
    });
    return click;
  }

  it("reads on from a tap on the right side and back from the left", () => {
    mount();
    const text = area.querySelector("p") as HTMLElement;

    tap(text, 760);
    tap(text, 30);
    tap(text, 400);

    expect(turns).toEqual([1, -1]);
  });

  it("reads on from the left side of right-to-left text", () => {
    mount({ rtl: true });

    tap(area.querySelector("p") as HTMLElement, 30);

    expect(turns).toEqual([1]);
  });

  it("leaves mouse clicks and links to the page", () => {
    mount();

    tap(area.querySelector("p") as HTMLElement, 760, "mouse");
    tap(area.querySelector("a") as HTMLElement, 760);
    tap(area.querySelector("summary") as HTMLElement, 760);

    expect(turns).toEqual([]);
  });

  it("leaves a tap that clears a selection to the page", () => {
    mount();
    const text = area.querySelector("p") as HTMLElement;
    getSelection()?.selectAllChildren(text);
    // The press clears the selection before the click arrives.
    text.addEventListener("pointerdown", () =>
      getSelection()?.removeAllRanges(),
    );

    tap(text, 760);

    expect(turns).toEqual([]);
  });

  it("places a tap inside a frame by where the frame sits", () => {
    const frame = sized(document.createElement("iframe"), 300, 500);
    area.append(frame);
    const chapter = frame.contentDocument as Document;
    chapter.body.innerHTML = "<p>Loomings</p>";
    mount({ frames: [chapter] });

    // 150px into a frame 300px from the left is the middle of the area.
    tap(chapter.querySelector("p") as HTMLElement, 150);
    tap(chapter.querySelector("p") as HTMLElement, 450);

    expect(turns).toEqual([1]);
  });

  it("places a tap inside a frame that a fixed layout scales to fit", () => {
    const frame = sized(document.createElement("iframe"), 0, 800);
    // A 1600px page shown at half size.
    Object.defineProperty(frame, "offsetWidth", { value: 1600 });
    area.append(frame);
    const chapter = frame.contentDocument as Document;
    chapter.body.innerHTML = "<p>Panel</p>";
    mount({ frames: [chapter] });

    tap(chapter.querySelector("p") as HTMLElement, 800);
    tap(chapter.querySelector("p") as HTMLElement, 1500);

    expect(turns).toEqual([1]);
  });

  it("turns instead of toggling the floating controls", () => {
    const change = vi.fn();
    const stop = listenForReadingChromeGestures(area, {
      hidden: () => false,
      change,
    });
    mount();

    tap(area.querySelector("p") as HTMLElement, 760);
    tap(area.querySelector("p") as HTMLElement, 400);
    stop();

    expect(turns).toEqual([1]);
    expect(change).toHaveBeenCalledTimes(1);
  });
});
