import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  setFlashcardStudyLater,
  setFlashcardsArchived,
} from "@/app/actions/flashcards";
import {
  type CardMarkChange,
  useOptimisticCardMarks,
} from "@/components/flashcards/shared/use-optimistic-card-marks";
import { libraryKeys } from "@/lib/client-cache/queries";
import { createDeferred } from "@/test/deferred";

vi.mock("@/app/actions/flashcards", () => ({
  setFlashcardStudyLater: vi.fn(),
  setFlashcardsArchived: vi.fn(),
  bulkSetFlashcardsStudyLater: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const setFlashcardStudyLaterMock = vi.mocked(setFlashcardStudyLater);
const setFlashcardsArchivedMock = vi.mocked(setFlashcardsArchived);

interface Marks {
  id: string;
  studyLaterAt: Date | null;
  archivedAt: Date | null;
}

// A page that keeps the saved marks itself, like the flashcard detail page.
function MarkedCard({ initial }: Readonly<{ initial: Marks }>) {
  const [saved, setSaved] = useState(initial);
  const marks = useOptimisticCardMarks([saved]);
  const [card] = marks.cards;
  const keepSaved = (change: CardMarkChange) =>
    setSaved((current) => ({ ...current, ...change }));
  const shown = [
    card.studyLaterAt ? "Study later" : null,
    card.archivedAt ? "Archived" : null,
  ].filter(Boolean);
  return (
    <div>
      <p data-testid="marks">{shown.join(", ") || "None"}</p>
      <button
        type="button"
        onClick={() => marks.toggleStudyLater(card, keepSaved)}
      >
        Toggle study later
      </button>
      <button
        type="button"
        onClick={() =>
          void marks.setArchived(card.id, card.archivedAt === null, keepSaved)
        }
      >
        Toggle archived
      </button>
    </div>
  );
}

describe("useOptimisticCardMarks", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(async () => {
    vi.clearAllMocks();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  async function render(initial: Partial<Marks> = {}) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <MarkedCard
            initial={{
              id: "card-1",
              studyLaterAt: null,
              archivedAt: null,
              ...initial,
            }}
          />
        </QueryClientProvider>,
      );
    });
  }

  const shownMarks = () =>
    container.querySelector('[data-testid="marks"]')?.textContent;

  async function click(label: string) {
    await act(async () => {
      Array.from(container.querySelectorAll("button"))
        .find((button) => button.textContent === label)
        ?.click();
    });
  }

  // A later card write cancels this save's refetch, so the cached list must
  // already hold the saved mark or it would show the old one meanwhile.
  it("shows a new mark before its save lands and keeps the saved one, in cached lists too", async () => {
    const listKey = [...libraryKeys.flashcards, { pageIndex: 0 }];
    queryClient.setQueryData(listKey, {
      items: [{ id: "card-1", studyLaterAt: null, archivedAt: null }],
      total: 1,
      folderCardCount: null,
    });
    const save =
      createDeferred<Awaited<ReturnType<typeof setFlashcardStudyLater>>>();
    setFlashcardStudyLaterMock.mockReturnValue(save.promise);
    await render();

    await click("Toggle study later");
    expect(shownMarks()).toBe("Study later");
    expect(setFlashcardStudyLaterMock).toHaveBeenCalledWith({
      id: "card-1",
      studyLater: true,
    });

    const markedAt = new Date("2026-12-17T12:00:00.000Z");
    await act(async () => {
      save.resolve({ success: true, studyLaterAt: markedAt });
      await save.promise;
    });
    expect(shownMarks()).toBe("Study later");
    expect(
      queryClient.getQueryData<{ items: Marks[] }>(listKey)?.items[0]
        .studyLaterAt,
    ).toEqual(markedAt);
  });

  it("puts the saved mark back with a toast when the save fails", async () => {
    const save =
      createDeferred<Awaited<ReturnType<typeof setFlashcardsArchived>>>();
    setFlashcardsArchivedMock.mockReturnValue(save.promise);
    await render({ studyLaterAt: new Date() });

    await click("Toggle archived");
    // Archiving clears the study-later mark, as the server does.
    expect(shownMarks()).toBe("Archived");

    await act(async () => {
      save.resolve({ success: false, errorCode: "flashcards.notFound" });
      await save.promise;
    });
    expect(shownMarks()).toBe("Study later");
    expect(toast.error).toHaveBeenCalledTimes(1);
  });
});
