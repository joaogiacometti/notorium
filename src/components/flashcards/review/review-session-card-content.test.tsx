import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { AssistantWorkspaceProvider } from "@/components/assistant/assistant-workspace-provider";
import { makeCard } from "@/components/flashcards/review/flashcard-review-client-test-support";
import { ReviewSessionCardContent } from "@/components/flashcards/review/review-session-card-content";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToHtml } from "@/lib/editor/document-html";
import { clozeDocument } from "@/test/cloze";
import { testDocument } from "@/test/document";
import { FakeFlashcardEditChat } from "@/test/fake-flashcard-edit-chat";
import { testArea, testOcclusion } from "@/test/occlusion";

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

function renderCard(
  revealed: boolean,
  cardId = "card-1",
  overrides: Partial<FlashcardReviewEntity> = {},
) {
  return act(() =>
    root.render(
      <AssistantWorkspaceProvider transport={new FakeFlashcardEditChat()}>
        <ReviewSessionCardContent
          card={{ ...makeCard(cardId), ...overrides }}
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

describe("cloze cards", () => {
  const cloze = {
    type: "cloze",
    part: 1,
    front: clozeDocument("{{c1::Paris}} is in {{c2::France}}"),
    back: testDocument(""),
  } as const;

  it("asks one blank and never holds its answer before the reveal", async () => {
    await renderCard(false, "card-1", cloze);

    expect(container.textContent).toContain("?</span> is in France");
    expect(container.innerHTML).not.toContain("Paris");
  });

  it("answers inside the sentence, without a back", async () => {
    await renderCard(true, "card-1", cloze);

    expect(container.innerHTML).toContain("Paris");
    expect(headings()).toEqual(["Text"]);
  });
});

describe("image occlusion cards", () => {
  const picture = {
    type: "image_occlusion",
    part: 1,
    front: testDocument(""),
    back: testDocument(""),
    occlusion: testOcclusion([testArea(1), testArea(2)]),
  } as const;

  function button(name: string) {
    return Array.from(container.querySelectorAll("button")).find(
      ({ textContent }) => textContent === name,
    );
  }

  it("asks one area and has only the picture", async () => {
    await renderCard(false, "card-1", picture);

    expect(headings()).toEqual(["Picture"]);
    expect(
      container.querySelector('img[alt="Picture with a hidden area"]'),
    ).not.toBeNull();

    await renderCard(true, "card-1", picture);

    expect(headings()).toEqual(["Picture"]);
    expect(
      container.querySelector('img[alt="Picture with the asked area shown"]'),
    ).not.toBeNull();
  });

  it("shows the other areas only once the answer is out", async () => {
    await renderCard(false, "card-1", picture);
    expect(button("Show the other areas")).toBeUndefined();

    await renderCard(true, "card-1", picture);
    await act(async () => button("Show the other areas")?.click());

    expect(button("Cover the other areas")).toBeDefined();
  });

  it("has nothing to uncover when the other areas are in view", async () => {
    await renderCard(true, "card-1", {
      ...picture,
      occlusion: { ...picture.occlusion, hideAll: false },
    });

    expect(button("Show the other areas")).toBeUndefined();
  });
});

function headings() {
  return Array.from(container.querySelectorAll("h3")).map(
    ({ textContent }) => textContent,
  );
}
