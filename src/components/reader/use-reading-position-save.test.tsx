import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useReadingPositionSave } from "@/components/reader/use-reading-position-save";

type Page = { page: number; pageCount: number };

class FakeReadingPositionStore {
  readonly saves: Array<{ id: string } & Page> = [];

  save = async (id: string, position: Page) => {
    this.saves.push({ id, ...position });
  };
}

interface HarnessProps {
  fileId?: string;
  page: number;
  store: FakeReadingPositionStore;
}

function ReadingHarness({
  fileId = "p1",
  page,
  store,
}: Readonly<HarnessProps>) {
  useReadingPositionSave({
    fileId,
    position: { page, pageCount: 10 },
    keyOf: (position) => String(position.page),
    initialKey: "3",
    save: store.save,
  });
  return null;
}

describe("useReadingPositionSave", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function render(props: HarnessProps) {
    act(() => root.render(<ReadingHarness {...props} />));
  }

  it("saves only the position where reading settles", () => {
    const store = new FakeReadingPositionStore();
    render({ page: 3, store });
    render({ page: 4, store });
    render({ page: 5, store });

    act(() => vi.advanceTimersByTime(1500));

    expect(store.saves).toEqual([{ id: "p1", page: 5, pageCount: 10 }]);
    act(() => root.unmount());
  });

  it("does not save the position the reader opened at", () => {
    const store = new FakeReadingPositionStore();
    render({ page: 3, store });

    act(() => vi.advanceTimersByTime(1500));
    act(() => root.unmount());

    expect(store.saves).toEqual([]);
  });

  it("saves a pending position right away when the reader closes", () => {
    const store = new FakeReadingPositionStore();
    render({ page: 3, store });
    render({ page: 8, store });

    act(() => root.unmount());

    expect(store.saves).toEqual([{ id: "p1", page: 8, pageCount: 10 }]);
  });

  it("saves a pending position to the file it was read in", () => {
    const store = new FakeReadingPositionStore();
    render({ page: 8, store });
    render({ fileId: "p2", page: 1, store });

    expect(store.saves).toEqual([{ id: "p1", page: 8, pageCount: 10 }]);
    act(() => root.unmount());
  });
});
