import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OcclusionField } from "@/components/flashcards/occlusion/occlusion-field";
import type { ImageOcclusion } from "@/features/flashcards/image-occlusion";
import { useEscapeLayer } from "@/lib/shortcuts/escape-layer";
import { testArea, testOcclusion } from "@/test/occlusion";

const picture = testOcclusion([]).image;
const upload = vi.hoisted(() => ({
  result: null as string | null | Promise<string>,
  size: null as { width: number; height: number } | null,
}));

vi.mock("@/components/shared/tiptap-helpers", () => ({
  uploadImageFile: async () => upload.result,
}));
vi.mock("@/lib/attachments/image-size", () => ({
  readImageSize: async () => upload.size,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

let container: HTMLDivElement;
let root: Root;
let value: ImageOcclusion | null;
const onCtrlEnter = vi.fn();

function Harness({ initial }: Readonly<{ initial: ImageOcclusion | null }>) {
  const [current, setCurrent] = useState(initial);
  value = current;
  return (
    <OcclusionField
      id="picture"
      value={current}
      invalid={false}
      lastPart={0}
      onChange={setCurrent}
      onCtrlEnter={onCtrlEnter}
      onUploadPendingChange={() => {}}
    />
  );
}

function HarnessWithModeEscape({
  initial,
  onModeEscape,
}: Readonly<{ initial: ImageOcclusion | null; onModeEscape: () => void }>) {
  useEscapeLayer({ enabled: true, tier: "mode", onEscape: onModeEscape });
  return <Harness initial={initial} />;
}

const render = (initial: ImageOcclusion | null) =>
  act(async () => root.render(<Harness initial={initial} />));

const named = <T extends HTMLElement = HTMLElement>(label: string) =>
  container.querySelector<T>(`[aria-label="${label}"]`) as T;

const canvas = () => named("Hidden areas on the picture");

const click = (label: string) =>
  act(async () => {
    const button = Array.from(container.querySelectorAll("button")).find(
      (each) => (each.ariaLabel ?? each.textContent) === label,
    );
    button?.click();
  });

/** jsdom has no layout: the canvas is 100 pixels square, so pixels are percents. */
async function drag(
  target: Element,
  from: [number, number],
  to: [number, number],
  shiftKey = false,
) {
  const fire = (type: string, [clientX, clientY]: [number, number]) =>
    act(async () => {
      target.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          isPrimary: true,
          button: 0,
          clientX,
          clientY,
          shiftKey,
        }),
      );
    });
  await fire("pointerdown", from);
  await fire("pointermove", to);
  await fire("pointerup", to);
}

async function press(
  target: Element,
  key: string,
  init: KeyboardEventInit = {},
) {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  await act(async () => {
    target.dispatchEvent(event);
  });
  return event;
}

const boxOf = (index: number) => value?.areas[index].boxes[0];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 100),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("choosing the picture", () => {
  async function choose(file: File) {
    const input = named<HTMLInputElement>("Choose picture");
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () =>
      input.dispatchEvent(new Event("change", { bubbles: true })),
    );
  }
  const file = new File(["x"], "cell.png", { type: "image/png" });

  it("starts a card with everything covered by default", async () => {
    upload.result = picture.src;
    upload.size = { width: 800, height: 600 };
    await render(null);

    await choose(file);

    expect(value).toEqual({ image: picture, hideAll: true, areas: [] });
  });

  it("keeps the areas when the picture is replaced", async () => {
    upload.result = "/new.webp";
    upload.size = { width: 1600, height: 1200 };
    await render(testOcclusion([testArea(1)]));

    await choose(file);

    expect(value?.image).toEqual({
      src: "/new.webp",
      width: 1600,
      height: 1200,
    });
    expect(value?.areas).toEqual([testArea(1)]);
  });

  it("keeps what was edited while the new picture uploaded", async () => {
    const { promise, resolve } = Promise.withResolvers<string>();
    upload.result = promise;
    upload.size = { width: 1600, height: 1200 };
    await render(testOcclusion([testArea(1)]));

    await choose(file);
    await click("Cover an area");
    await act(async () =>
      container.querySelector<HTMLElement>('[role="switch"]')?.click(),
    );
    await act(async () => resolve("/new.webp"));

    expect(value?.image.src).toBe("/new.webp");
    expect(value?.areas).toHaveLength(2);
    expect(value?.hideAll).toBe(false);
  });

  it("abandons an upload once the picture is left, unblocking the card", async () => {
    const { promise, resolve } = Promise.withResolvers<string>();
    upload.result = promise;
    upload.size = { width: 800, height: 600 };
    const onChange = vi.fn();
    const pending: boolean[] = [];
    await act(async () =>
      root.render(
        <OcclusionField
          id="picture"
          value={null}
          invalid={false}
          lastPart={0}
          onChange={onChange}
          onUploadPendingChange={(next) => pending.push(next)}
        />,
      ),
    );
    await choose(file);
    expect(pending).toEqual([true]);

    await act(async () => root.render(null));
    await act(async () => resolve(picture.src));

    expect(pending).toEqual([true, false]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("says why a file or a picture cannot be used", async () => {
    await render(null);
    await choose(new File(["x"], "notes.txt", { type: "text/plain" }));
    expect(toast.error).toHaveBeenLastCalledWith("Choose an image file.");

    upload.result = picture.src;
    upload.size = null;
    await act(async () => root.unmount());
    root = createRoot(container);
    await render(null);
    await choose(file);

    expect(toast.error).toHaveBeenLastCalledWith(
      "Could not open this picture. Try another one.",
    );
    expect(value).toBeNull();
  });
});

describe("covering a picture", () => {
  it("covers what is dragged over, and ignores a mere press", async () => {
    await render(testOcclusion([]));

    await drag(canvas(), [50, 50], [51, 51]);
    expect(value?.areas).toEqual([]);
    await drag(canvas(), [60, 40], [20, 20]);

    expect(value?.areas).toHaveLength(1);
    expect(boxOf(0)?.x).toBeCloseTo(0.2);
    expect(boxOf(0)?.width).toBeCloseTo(0.4);
  });

  it("moves an area by dragging it, and takes the drag back in one undo", async () => {
    await render(testOcclusion([testArea(1)]));

    await drag(named("Hidden area 1"), [10, 10], [30, 20]);

    expect(boxOf(0)?.x).toBeCloseTo(0.3);
    expect(boxOf(0)?.y).toBeCloseTo(0.2);

    await press(canvas(), "z", { ctrlKey: true });
    expect(value?.areas).toEqual([testArea(1)]);
  });

  it("resizes an area by its corner and by its edge", async () => {
    const box = { x: 0.2, y: 0.2, width: 0.2, height: 0.2 };
    await render(testOcclusion([testArea(1, { boxes: [box] })]));
    await press(canvas(), "a", { ctrlKey: true });
    const grip = (name: string) =>
      container.querySelector(`[data-handle="${name}"]`) as Element;

    await drag(grip("se"), [40, 40], [60, 50]);
    expect(boxOf(0)?.width).toBeCloseTo(0.4);
    expect(boxOf(0)?.height).toBeCloseTo(0.3);

    await drag(grip("w"), [20, 30], [10, 90]);
    expect(boxOf(0)?.x).toBeCloseTo(0.1);
    expect(boxOf(0)?.width).toBeCloseTo(0.5);
    expect(boxOf(0)?.height).toBeCloseTo(0.3);
  });

  it("adds, moves, and resizes an area without a pointer", async () => {
    await render(testOcclusion([]));

    await click("Cover an area");
    const before = boxOf(0);
    await press(canvas(), "ArrowRight");
    await press(canvas(), "ArrowDown", { shiftKey: true });

    expect(boxOf(0)?.x).toBeCloseTo((before?.x ?? 0) + 0.01);
    expect(boxOf(0)?.height).toBeCloseTo((before?.height ?? 0) + 0.01);
  });

  it("asks the areas picked with Shift together, then apart again", async () => {
    await render(testOcclusion([testArea(1), testArea(2)]));
    await drag(named("Hidden area 1"), [10, 10], [10, 10]);
    await drag(named("Hidden area 2"), [10, 20], [10, 20], true);

    await click("Ask together");
    expect(value?.areas.map(({ boxes }) => boxes.length)).toEqual([2]);

    await press(canvas(), "g", { ctrlKey: true });
    expect(value?.areas.map(({ boxes }) => boxes.length)).toEqual([1, 1]);
  });

  it("deletes and brings back areas from the keyboard", async () => {
    await render(testOcclusion([testArea(1), testArea(2)]));

    await press(canvas(), "a", { ctrlKey: true });
    await press(canvas(), "Delete");
    expect(value?.areas).toEqual([]);

    await press(canvas(), "z", { ctrlKey: true });
    expect(value?.areas).toHaveLength(2);
  });

  it("saves the card on Ctrl+Enter and Cmd+Enter", async () => {
    await render(testOcclusion([testArea(1)]));

    await press(canvas(), "Enter", { ctrlKey: true });
    await press(named("Cover an area"), "Enter", { metaKey: true });

    expect(onCtrlEnter).toHaveBeenCalledTimes(2);
  });

  it("drops the selection on Escape before anything around it closes", async () => {
    await render(testOcclusion([testArea(1)]));
    await press(canvas(), "a", { ctrlKey: true });

    expect((await press(canvas(), "Escape")).defaultPrevented).toBe(true);
    expect((await press(canvas(), "Escape")).defaultPrevented).toBe(false);
  });

  it("drops the selection on Escape via the selection layer even when focus is outside the canvas", async () => {
    const onModeEscape = vi.fn();
    await act(async () =>
      root.render(
        <HarnessWithModeEscape
          initial={testOcclusion([testArea(1)])}
          onModeEscape={onModeEscape}
        />,
      ),
    );
    await press(canvas(), "a", { ctrlKey: true });
    expect(named("Hidden area 1").getAttribute("aria-pressed")).toBe("true");

    await press(document.body, "Escape");
    expect(named("Hidden area 1").getAttribute("aria-pressed")).toBe("false");
    expect(onModeEscape).not.toHaveBeenCalled();

    await press(document.body, "Escape");
    expect(onModeEscape).toHaveBeenCalledTimes(1);
  });

  it("numbers areas in order, whatever their question is", async () => {
    await render(testOcclusion([testArea(4), testArea(7)]));

    expect(named("Hidden area 1")).not.toBeNull();
    expect(named("Hidden area 2")).not.toBeNull();
  });

  it("offers to show the others in review once there are others", async () => {
    await render(testOcclusion([testArea(1)]));
    const hideAll = () =>
      container.querySelector<HTMLElement>('[role="switch"]');
    expect(hideAll()).toBeNull();

    await click("Cover an area");
    await act(async () => hideAll()?.click());

    expect(value?.hideAll).toBe(false);
  });
});
