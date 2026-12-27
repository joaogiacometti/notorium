import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  reviewFlashcard,
  undoFlashcardReview,
} from "@/app/actions/flashcard-review";
import {
  gradeCurrentCard,
  makeCard,
  makeReviewState,
  pressAlt,
  savedReview,
} from "@/components/flashcards/review/flashcard-review-client-test-support";
import { FlashcardReviewSession } from "@/components/flashcards/review/flashcard-review-session";
import { useFrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { QueryProvider } from "@/components/shared/query-provider";
import type {
  FlashcardReviewEntity,
  UndoFlashcardReviewResult,
} from "@/features/flashcard-review/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { documentToHtml } from "@/lib/editor/document-html";
import { clozeDocument } from "@/test/cloze";
import { createDeferred } from "@/test/deferred";
import { testDocument } from "@/test/document";
import { FakeSpeechSynthesis } from "@/test/fake-speech-synthesis";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("@/app/actions/flashcard-review", () => ({
  reviewFlashcard: vi.fn(),
  undoFlashcardReview: vi.fn(),
}));

vi.mock("@/app/actions/flashcards", () => ({
  editFlashcard: vi.fn(),
  setFlashcardStudyLater: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardReviewState: vi.fn(),
}));

vi.mock("@/components/shortcuts/shortcuts-suspension-context", () => ({
  useShortcutsDialogOpen: () => false,
}));

vi.mock("@/components/shared/lazy-tiptap-renderer", () => ({
  LazyTiptapRenderer: ({ content }: { content: RichTextDocument }) => (
    <div>{documentToHtml(content)}</div>
  ),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const reviewFlashcardMock = vi.mocked(reviewFlashcard);

function speakingCard(id: string): FlashcardReviewEntity {
  return { ...makeCard(id), speakFront: true };
}

function speakButton() {
  return document.body.querySelector<HTMLButtonElement>(
    'button[aria-label="Read front aloud"]',
  );
}

function pressAltS() {
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "ß", code: "KeyS", altKey: true }),
  );
}

// Shows what the hook offers for one card, without a whole session around it.
function SpeechProbe({ card }: Readonly<{ card: FlashcardReviewEntity }>) {
  const speech = useFrontSpeech(card);
  return speech.status === "ready" ? (
    <button type="button" onClick={speech.speak}>
      Speak
    </button>
  ) : (
    <span>{speech.status}</span>
  );
}

describe("reading the front aloud in review", () => {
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
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function renderReview(cards: FlashcardReviewEntity[]) {
    await act(async () => {
      root.render(
        <QueryProvider>
          <FlashcardReviewSession
            initialState={makeReviewState(cards.length, cards)}
            folders={[]}
          />
        </QueryProvider>,
      );
    });
  }

  it("reads an opted-in front in English from the button and Alt+S", async () => {
    const speech = new FakeSpeechSynthesis().install();
    await renderReview([speakingCard("card-1")]);

    await act(async () => speakButton()?.click());
    expect(speech.speaking).toMatchObject({
      text: "card-1 front",
      lang: "en-US",
    });

    await act(async () => pressAltS());
    expect(speech.spoken).toHaveLength(2);
    expect(speech.speaking?.text).toBe("card-1 front");
  });

  it("reads a blank as a blank, never as its answer", async () => {
    const speech = new FakeSpeechSynthesis().install();
    const front = clozeDocument("{{c1::Paris}} is in {{c2::France}}");
    const cloze = { ...speakingCard("card-1"), type: "cloze", front } as const;

    await renderReview([cloze]);
    await act(async () => speakButton()?.click());
    expect(speech.speaking?.text).toBe("blank is in France");

    await act(async () => root.unmount());
    root = createRoot(container);
    await renderReview([{ ...cloze, part: 2 }]);
    await act(async () => speakButton()?.click());
    expect(speech.speaking?.text).toBe("Paris is in blank");
  });

  it("offers nothing on cards that have not opted in", async () => {
    const speech = new FakeSpeechSynthesis().install();
    await renderReview([makeCard("card-1")]);

    expect(speakButton()).toBeNull();
    await act(async () => pressAltS());
    expect(speech.spoken).toEqual([]);
  });

  it("offers nothing when the front has no text", async () => {
    const speech = new FakeSpeechSynthesis().install();
    await renderReview([
      {
        ...speakingCard("card-1"),
        front: testDocument('<p><img src="/front.webp"></p>'),
      },
    ]);

    expect(speakButton()).toBeNull();
    await act(async () => pressAltS());
    expect(speech.spoken).toEqual([]);
  });

  it("explains a disabled button when the browser cannot speak", async () => {
    await renderReview([speakingCard("card-1")]);

    const button = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="Reading aloud isn\'t available in this browser"]',
    );
    expect(button?.disabled).toBe(true);
  });

  it("keeps reading through a reveal but stops on the next card", async () => {
    const speech = new FakeSpeechSynthesis().install();
    const first = speakingCard("card-1");
    reviewFlashcardMock.mockReturnValue(new Promise(() => {}));
    await renderReview([first, speakingCard("card-2")]);

    await act(async () => pressAltS());
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    });
    expect(speech.speaking?.text).toBe("card-1 front");

    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "3" }));
    });
    expect(speech.speaking).toBeNull();
  });

  it("keeps reading an undone card while the undo saves", async () => {
    const speech = new FakeSpeechSynthesis().install();
    const card = speakingCard("card-1");
    const undo = createDeferred<UndoFlashcardReviewResult>();
    reviewFlashcardMock.mockResolvedValue(savedReview());
    vi.mocked(undoFlashcardReview).mockReturnValue(undo.promise);
    await renderReview([card]);
    await gradeCurrentCard();
    await pressAlt("u");

    await act(async () => pressAltS());
    await act(async () => undo.resolve({ success: true }));
    expect(speech.speaking?.text).toBe("card-1 front");
  });

  it("stops reading when the session closes", async () => {
    const speech = new FakeSpeechSynthesis().install();
    await renderReview([speakingCard("card-1")]);

    await act(async () => pressAltS());
    await act(async () => root.unmount());
    expect(speech.speaking).toBeNull();
    root = createRoot(container);
  });

  it("stops reading when the card is saved with speech turned off", async () => {
    const speech = new FakeSpeechSynthesis().install();
    const card = speakingCard("card-1");
    await act(async () => root.render(<SpeechProbe card={card} />));

    await act(async () => container.querySelector("button")?.click());
    expect(speech.speaking?.text).toBe("card-1 front");

    await act(async () =>
      root.render(<SpeechProbe card={{ ...card, speakFront: false }} />),
    );
    expect(speech.speaking).toBeNull();
  });

  it("does not claim speech is unavailable before the page hydrates", () => {
    new FakeSpeechSynthesis().install();

    expect(renderToString(<SpeechProbe card={speakingCard("card-1")} />)).toBe(
      "<span>off</span>",
    );
  });
});
