import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { AssistantWorkspaceProvider } from "@/components/assistant/assistant-workspace-provider";
import { makeCard } from "@/components/flashcards/review/flashcard-review-client-test-support";
import { ReviewSessionCardContent } from "@/components/flashcards/review/review-session-card-content";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToHtml } from "@/lib/editor/document-html";
import { FakeFlashcardEditChat } from "@/test/fake-flashcard-edit-chat";

vi.mock("@/components/shared/lazy-tiptap-renderer", () => ({
  LazyTiptapRenderer: ({ content }: { content: RichTextDocument }) => (
    <div>{documentToHtml(content)}</div>
  ),
}));

const ASSISTED_NOTE = "If it helped you recall, grade Hard or Again.";

let container: HTMLDivElement;
let root: Root;

function AskButton() {
  const workspace = useAssistantWorkspace();
  return (
    <button type="button" onClick={() => void workspace?.send("Hint?")}>
      Ask
    </button>
  );
}

function renderCard(revealed: boolean, cardId = "card-1") {
  return act(() =>
    root.render(
      <AssistantWorkspaceProvider transport={new FakeFlashcardEditChat()}>
        <ReviewSessionCardContent
          card={makeCard(cardId)}
          folderLabel="Biology"
          revealed={revealed}
          frontSpeech={{ status: "off" }}
        />
        <AskButton />
      </AssistantWorkspaceProvider>,
    ),
  );
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
});

it("suggests a lower grade after asking the assistant before reveal", async () => {
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  expect(container.textContent).not.toContain(ASSISTED_NOTE);

  await renderCard(true);

  expect(container.textContent).toContain(ASSISTED_NOTE);
});

it("shows no grading note when the answer was recalled unaided", async () => {
  await renderCard(true);
  await act(async () => container.querySelector("button")?.click());

  expect(container.textContent).not.toContain(ASSISTED_NOTE);
});

it("clears assisted recall when the same card starts another attempt", async () => {
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  await renderCard(true);
  expect(container.textContent).toContain(ASSISTED_NOTE);

  await renderCard(false);
  await renderCard(true);
  expect(container.textContent).not.toContain(ASSISTED_NOTE);
});

it("does not carry assistance through another card and back", async () => {
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  await renderCard(true);
  await renderCard(false, "card-2");
  await renderCard(false);
  await renderCard(true);
  expect(container.textContent).not.toContain(ASSISTED_NOTE);
});

it("records fresh assistance on a repeated attempt", async () => {
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  await renderCard(true);
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  await renderCard(true);
  expect(container.textContent).toContain(ASSISTED_NOTE);
});

it("clears assistance when switching cards while the answer stays hidden", async () => {
  await renderCard(false);
  await act(async () => container.querySelector("button")?.click());
  await renderCard(false, "card-2");
  await renderCard(true);
  expect(container.textContent).not.toContain(ASSISTED_NOTE);
});

it("scrolls the start of the answer into view on reveal, like Anki", async () => {
  const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
  await renderCard(false);
  expect(scrollIntoView).toHaveBeenLastCalledWith(
    expect.objectContaining({ block: "start" }),
  );
  const cardTop = scrollIntoView.mock.contexts.at(-1) as Element;

  await renderCard(true);

  const answerTop = scrollIntoView.mock.contexts.at(-1) as Element;
  expect(answerTop).not.toBe(cardTop);
  expect(answerTop.textContent).toContain("Back");
  expect(answerTop.textContent).not.toContain("Front");
});

class FakeResizeObserver {
  static latest: FakeResizeObserver | null = null;
  connected = true;
  constructor(readonly onResize: () => void) {
    FakeResizeObserver.latest = this;
  }
  observe() {}
  disconnect() {
    this.connected = false;
  }
  resize() {
    if (this.connected) this.onResize();
  }
}

function keydown(key: string) {
  return new KeyboardEvent("keydown", { key, bubbles: true });
}

it.each([
  { via: "Space", reveal: keydown(" "), interrupt: keydown("ArrowDown") },
  { via: "Enter", reveal: keydown("Enter"), interrupt: keydown("ArrowDown") },
  {
    via: "click",
    reveal: new MouseEvent("click", { bubbles: true }),
    interrupt: new WheelEvent("wheel"),
  },
  {
    via: "click",
    reveal: new MouseEvent("click", { bubbles: true }),
    interrupt: new Event("touchstart"),
  },
])(
  "anchors the answer after $via until $interrupt.type",
  async ({ reveal, interrupt }) => {
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    await renderCard(false);

    // Commit the reveal before its event bubbles from document to window.
    document.addEventListener(reveal.type, () => renderCard(true), {
      once: true,
    });
    document.dispatchEvent(reveal);

    scrollIntoView.mockClear();
    FakeResizeObserver.latest?.resize();
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "start" });

    window.dispatchEvent(interrupt);
    scrollIntoView.mockClear();
    FakeResizeObserver.latest?.resize();
    expect(scrollIntoView).not.toHaveBeenCalled();
  },
);
