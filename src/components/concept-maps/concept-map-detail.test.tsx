import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptMapDetail } from "@/components/concept-maps/concept-map-detail";
import type { ConceptMapContent } from "@/features/concept-maps/contract";
import { REDUCED_MOTION_QUERY } from "@/lib/ui/view-motion";

const { saveMock } = vi.hoisted(() => ({ saveMock: vi.fn() }));

vi.mock("@/app/actions/concept-maps", () => ({
  saveConceptMap: (input: unknown) => saveMock(input),
  renameConceptMap: vi.fn(),
  deleteConceptMap: vi.fn(),
}));
vi.mock("@/app/actions/files", () => ({}));
vi.mock("@/app/actions/notes", () => ({}));
vi.mock("@/app/actions/quizzes", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
// The real one splits the editor into its own chunk; here it loads directly.
vi.mock("next/dynamic", async () => {
  const { ConceptMapEditor } = await import(
    "@/components/concept-maps/concept-map-editor"
  );
  return { default: () => ConceptMapEditor };
});

const weather: ConceptMapContent = {
  concepts: [
    { id: "rain", text: "Rain", x: 0, y: 0 },
    { id: "floods", text: "Floods", x: 0, y: 200 },
  ],
  links: [{ id: "l1", from: "rain", to: "floods", label: "causes" }],
};

describe("ConceptMapDetail", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    // D3 cannot animate zoom in jsdom's zero-size viewport.
    const matchMedia = window.matchMedia;
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...matchMedia(query),
      matches: query === REDUCED_MOTION_QUERY,
    }));
    saveMock.mockReset().mockResolvedValue({ success: true, folderId: "f1" });
    queryClient = new QueryClient();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    queryClient.clear();
    container.remove();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function open(content: ConceptMapContent) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ConceptMapDetail
            conceptMap={{ id: "m1", folderId: "f1", title: "Map", content }}
            folderPath="Science::Weather"
          />
        </QueryClientProvider>,
      );
    });
  }

  function button(name: string) {
    const found = [...container.querySelectorAll("button")].find(
      (each) =>
        each.getAttribute("aria-label") === name ||
        each.textContent?.trim() === name,
    );
    if (!found) throw new Error(`No button named ${name}`);
    return found;
  }

  function concept(id: string) {
    const found = container.querySelector<HTMLElement>(`[data-id="${id}"]`);
    if (!found) throw new Error(`No concept ${id}`);
    return found;
  }

  async function press(target: Element, key: string, init?: KeyboardEventInit) {
    await act(async () => {
      target.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          bubbles: true,
          cancelable: true,
          ...init,
        }),
      );
    });
  }

  async function type(text: string) {
    const field = container.querySelector("textarea");
    if (!field) throw new Error("Nothing is being edited");
    field.value = text;
    await press(field, "Enter");
  }

  async function autosave() {
    await act(async () => vi.advanceTimersByTimeAsync(1000));
  }

  it("saves the first concept added to an empty map", async () => {
    await open({ concepts: [], links: [] });
    await act(async () => button("Add concept").click());
    await autosave();
    expect(saveMock).not.toHaveBeenCalled();

    await type("Rain");
    await autosave();
    expect(saveMock).toHaveBeenCalledExactlyOnceWith({
      id: "m1",
      content: {
        concepts: [expect.objectContaining({ text: "Rain" })],
        links: [],
      },
    });
  });

  // jsdom has no layout, so links are saved but not drawn; the E2E spec types
  // the words on one.
  it("links two concepts with the keyboard alone", async () => {
    await open({ ...weather, links: [] });
    await press(concept("rain"), "Enter");
    await act(async () => button("Link to another concept").click());
    await press(concept("floods"), "Enter");
    await autosave();
    expect(saveMock.mock.lastCall?.[0].content.links).toEqual([
      expect.objectContaining({ from: "rain", to: "floods" }),
    ]);
  });

  it("renames a concept by double-clicking it, adding nothing", async () => {
    await open(weather);
    await act(async () => {
      concept("rain")
        .querySelector("span")
        ?.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    expect(container.querySelector("textarea")?.value).toBe("Rain");
    await type("Storms");
    await autosave();
    expect(saveMock.mock.lastCall?.[0].content.concepts).toEqual([
      { ...weather.concepts[0], text: "Storms" },
      weather.concepts[1],
    ]);
  });

  it("deletes the selected concept and restores it with undo", async () => {
    await open(weather);
    await press(concept("rain"), "Enter");
    await press(concept("rain"), "Delete");
    expect(container.querySelector('[data-id="rain"]')).toBeNull();
    await press(document.body, "z", { ctrlKey: true });
    expect(concept("rain").textContent).toContain("Rain");
    await autosave();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it("titles the page, in zen mode too, and offers Rename in its menu", async () => {
    await open(weather);
    expect(container.querySelector("h1")?.textContent).toBe("Map");
    await press(button("Open concept map actions"), "Enter");
    const items = [...document.querySelectorAll('[role="menuitem"]')];
    expect(items.map((item) => item.textContent)).toEqual([
      "Rename",
      "Copy as plain text",
      "Delete",
    ]);
    await press(items[0], "Escape");
    await act(async () => button("Enter zen mode").click());
    expect(container.querySelector("h1")?.textContent).toBe("Map");
  });

  it("switches tools with V and H, except while typing", async () => {
    await open(weather);
    const isPressed = (name: string) =>
      button(name).getAttribute("aria-pressed") === "true";
    expect(isPressed("Select")).toBe(true);
    await press(document.body, "h");
    expect(isPressed("Move the canvas")).toBe(true);
    await press(document.body, "v", { ctrlKey: true });
    expect(isPressed("Move the canvas")).toBe(true);
    await act(async () => button("Add concept").click());
    const field = container.querySelector("textarea");
    if (!field) throw new Error("Nothing is being edited");
    await press(field, "v");
    expect(isPressed("Move the canvas")).toBe(true);
    await press(document.body, "v");
    expect(isPressed("Select")).toBe(true);
  });

  it("keeps the drawing in zen mode, which Esc leaves after the selection", async () => {
    await open(weather);
    await press(concept("rain"), "Enter");
    await act(async () => button("Enter zen mode").click());
    await press(concept("rain"), "Escape");
    expect(button("Exit zen mode")).toBeDefined();
    await press(document.body, "Escape");
    expect(button("Enter zen mode")).toBeDefined();
    expect(concept("rain").textContent).toContain("Rain");
  });

  it("grows a linked concept with Alt and an arrow", async () => {
    await open(weather);
    await press(concept("rain"), "Enter");
    await press(concept("rain"), "ArrowRight", { altKey: true });
    await type("Rivers");
    await autosave();
    const { concepts, links } = saveMock.mock.calls[0][0].content;
    const rivers = concepts.at(-1);
    expect(rivers).toMatchObject({ text: "Rivers", y: 0 });
    expect(rivers.x).toBeGreaterThan(0);
    expect(links.at(-1)).toMatchObject({ from: "rain", to: rivers.id });
  });

  it("keeps the drawing and offers a retry when saving fails", async () => {
    saveMock.mockResolvedValue({ errorCode: "conceptMaps.notFound" });
    await open(weather);
    await press(concept("rain"), "Enter");
    await press(concept("rain"), "Enter");
    await type("Storms");
    await autosave();
    expect(concept("rain").textContent).toContain("Storms");
    expect(button("Retry")).toBeDefined();
  });
});
