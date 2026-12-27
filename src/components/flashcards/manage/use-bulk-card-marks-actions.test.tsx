import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type BulkCardMarks,
  useBulkCardMarks,
} from "@/components/flashcards/manage/use-bulk-card-marks";
import type {
  FlashcardManageItem,
  FlashcardSelectionItem,
} from "@/features/flashcards/types";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

interface ToastCall {
  message: string;
  action?: { label: string; onClick: () => void };
}

const mocks = vi.hoisted(() => ({
  saveFlashcardsArchived: vi.fn(),
  saveFlashcardsStudyLater: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/components/flashcards/shared/save-flashcard-mark", () => ({
  saveFlashcardsArchived: mocks.saveFlashcardsArchived,
  saveFlashcardsStudyLater: mocks.saveFlashcardsStudyLater,
}));

vi.mock("sonner", () => ({
  toast: mocks.toast,
}));

const timestamp = new Date("2026-11-18T10:00:00.000Z");

function makePageCard(
  id: string,
  { studyLater = false, archived = false } = {},
): FlashcardManageItem {
  return {
    id,
    folderId: "folder-1",
    type: "basic",
    updatedAt: timestamp,
    studyLaterAt: studyLater ? timestamp : null,
    archivedAt: archived ? timestamp : null,
    lapseCount: 0,
    front: testDocument(`<p>Front ${id}</p>`),
    folderName: "Biology",
    folderPath: "Biology",
  };
}

function Harness({
  flashcards,
  selectedIds,
  selectedMarksById,
  onSaved,
  onMarks,
}: Readonly<{
  flashcards: FlashcardManageItem[];
  selectedIds: string[];
  selectedMarksById?: Readonly<Record<string, FlashcardSelectionItem>>;
  onSaved: () => void;
  onMarks: (marks: BulkCardMarks) => void;
}>) {
  onMarks(
    useBulkCardMarks({
      flashcards,
      selectedIds,
      selectedMarksById,
      onSaved,
    }),
  );
  return null;
}

function getLastToast(): ToastCall | undefined {
  const call = mocks.toast.mock.calls.at(-1);
  if (!call) return undefined;
  return {
    message: call[0] as string,
    action: (call[1] as { action?: ToastCall["action"] } | undefined)?.action,
  };
}

describe("useBulkCardMarks actions", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  let marks: BulkCardMarks;
  let onSaved: ReturnType<typeof vi.fn<() => void>>;

  async function renderMarks({
    flashcards,
    selectedIds,
    selectedMarksById,
  }: {
    flashcards: FlashcardManageItem[];
    selectedIds: string[];
    selectedMarksById?: Readonly<Record<string, FlashcardSelectionItem>>;
  }) {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <Harness
            flashcards={flashcards}
            selectedIds={selectedIds}
            selectedMarksById={selectedMarksById}
            onSaved={onSaved}
            onMarks={(next) => {
              marks = next;
            }}
          />
        </QueryClientProvider>,
      );
    });
  }

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
    onSaved = vi.fn<() => void>();
    mocks.saveFlashcardsArchived.mockResolvedValue({
      success: true,
      archivedAt: timestamp,
    });
    mocks.saveFlashcardsStudyLater.mockResolvedValue({
      success: true,
      studyLaterAt: timestamp,
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  it("confirms bulk archive and undoes exact prior state including study later", async () => {
    const flashcards = [
      makePageCard("a", { studyLater: true }),
      makePageCard("b"),
      makePageCard("c", { archived: true }),
    ];

    await renderMarks({ flashcards, selectedIds: ["a", "b", "c"] });

    await act(async () => {
      marks.applyArchive();
    });

    expect(mocks.saveFlashcardsArchived).not.toHaveBeenCalled();
    expect(marks.confirmation?.title).toBe("Archive flashcards");
    expect(marks.confirmation?.description).toContain("3 flashcards");

    await act(async () => {
      marks.confirmation?.onConfirm();
    });

    expect(marks.confirmation).toBeNull();
    expect(mocks.saveFlashcardsArchived).toHaveBeenCalledWith(
      queryClient,
      ["a", "b", "c"],
      true,
    );
    expect(onSaved).toHaveBeenCalledOnce();

    const lastToast = getLastToast();
    expect(lastToast?.message).toBe("3 flashcards archived");
    expect(lastToast?.action?.label).toBe("Undo");

    await act(async () => {
      lastToast?.action?.onClick();
      // A second click on the same toast action is ignored.
      lastToast?.action?.onClick();
    });

    // Only newly archived cards ("a", "b") are unarchived; "c" stays archived.
    expect(mocks.saveFlashcardsArchived).toHaveBeenCalledTimes(2);
    expect(mocks.saveFlashcardsArchived).toHaveBeenLastCalledWith(
      queryClient,
      ["a", "b"],
      false,
    );
    // Card "a" gets its study-later mark restored; "b" did not have one.
    expect(mocks.saveFlashcardsStudyLater).toHaveBeenCalledExactlyOnceWith(
      queryClient,
      ["a"],
      true,
    );
  });

  it("confirms bulk study later and undoes only newly marked cards", async () => {
    const flashcards = [
      makePageCard("a", { studyLater: true }),
      makePageCard("b"),
    ];

    await renderMarks({ flashcards, selectedIds: ["a", "b"] });

    await act(async () => {
      marks.applyStudyLater();
    });

    expect(mocks.saveFlashcardsStudyLater).not.toHaveBeenCalled();
    expect(marks.confirmation?.title).toBe("Mark flashcards for study later");

    await act(async () => {
      marks.confirmation?.onConfirm();
    });

    expect(marks.confirmation).toBeNull();
    expect(mocks.saveFlashcardsStudyLater).toHaveBeenCalledWith(
      queryClient,
      ["a", "b"],
      true,
    );

    const lastToast = getLastToast();
    expect(lastToast?.message).toBe("2 flashcards marked for study later");

    await act(async () => {
      lastToast?.action?.onClick();
    });

    // Only "b" changed, so Undo clears "b" and preserves "a".
    expect(mocks.saveFlashcardsStudyLater).toHaveBeenLastCalledWith(
      queryClient,
      ["b"],
      false,
    );
  });

  it("cancels without saving and confirms across off-page selections", async () => {
    const flashcards = [makePageCard("a")];
    const selectedMarksById: Record<string, FlashcardSelectionItem> = {
      a: { id: "a", studyLater: false, archived: false },
      b: { id: "b", studyLater: true, archived: false },
    };

    await renderMarks({
      flashcards,
      selectedIds: ["a", "b"],
      selectedMarksById,
    });

    await act(async () => {
      marks.applyArchive();
    });

    expect(mocks.saveFlashcardsArchived).not.toHaveBeenCalled();
    expect(marks.confirmation?.title).toBe("Archive flashcards");
    expect(marks.confirmation?.description).toContain("2 flashcards");

    // Cancelling closes without saving.
    await act(async () => {
      marks.confirmation?.onOpenChange(false);
    });
    expect(marks.confirmation).toBeNull();
    expect(mocks.saveFlashcardsArchived).not.toHaveBeenCalled();

    // Opening and confirming Study later runs the save across all selected ids.
    await act(async () => {
      marks.applyStudyLater();
    });
    expect(marks.confirmation?.title).toBe("Mark flashcards for study later");

    await act(async () => {
      marks.confirmation?.onConfirm();
    });

    expect(mocks.saveFlashcardsStudyLater).toHaveBeenCalledExactlyOnceWith(
      queryClient,
      ["a", "b"],
      true,
    );
    expect(onSaved).toHaveBeenCalledOnce();
    expect(marks.confirmation).toBeNull();
    expect(getLastToast()?.action?.label).toBe("Undo");
  });
});
