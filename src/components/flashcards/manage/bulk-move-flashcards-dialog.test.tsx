import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BulkMoveFlashcardsDialog } from "@/components/flashcards/manage/bulk-move-flashcards-dialog";
import type { FolderOption } from "@/features/folders/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const {
  bulkMoveFlashcardsMock,
  createFolderMock,
  getDecksMock,
  toastErrorMock,
} = vi.hoisted(() => ({
  bulkMoveFlashcardsMock: vi.fn(),
  createFolderMock: vi.fn(),
  getDecksMock: vi.fn(),
  toastErrorMock: vi.fn(),
}));

vi.mock("@/app/actions/folders", () => ({
  createFolder: createFolderMock,
}));

vi.mock("@/lib/read-api/folders", () => ({
  fetchFolderOptions: getDecksMock,
}));

vi.mock("@/app/actions/flashcards", () => ({
  bulkMoveFlashcards: bulkMoveFlashcardsMock,
}));

vi.mock("sonner", () => ({
  toast: {
    error: toastErrorMock,
  },
}));

const folders: FolderOption[] = [
  {
    id: "deck-1",
    userId: "user-1",
    parentFolderId: null,
    name: "Spanish",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    path: "Languages::Spanish",
  },
  {
    id: "deck-2",
    userId: "user-1",
    parentFolderId: "deck-1",
    name: "Verbs",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    path: "Languages::Spanish::Verbs",
  },
];

const createdFolder: FolderOption = {
  ...folders[0],
  id: "deck-3",
  parentFolderId: null,
  name: "Chemistry",
  path: "Chemistry",
};

function setInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function getSearchInput(): HTMLInputElement {
  const input = document.body.querySelector(
    'input[placeholder="Search folders by path"]',
  );

  if (!(input instanceof HTMLInputElement)) {
    throw new TypeError("Expected folder search input");
  }

  return input;
}

function getCombobox(): HTMLButtonElement {
  const combobox = document.body.querySelector(
    'button[aria-haspopup="listbox"]',
  );

  if (!(combobox instanceof HTMLButtonElement)) {
    throw new TypeError("Expected listbox trigger button");
  }

  return combobox;
}

function getCommandItems(): HTMLElement[] {
  return Array.from(
    document.body.querySelectorAll('[data-slot="command-item"]'),
  ).filter((item): item is HTMLElement => item instanceof HTMLElement);
}

describe("BulkMoveFlashcardsDialog", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  function renderDialog(ids: string[], onMoved = vi.fn()) {
    root.render(
      <QueryClientProvider client={queryClient}>
        <BulkMoveFlashcardsDialog
          ids={ids}
          open
          onMoved={onMoved}
          onOpenChange={vi.fn()}
        />
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
    getDecksMock.mockResolvedValue(folders);
    bulkMoveFlashcardsMock.mockResolvedValue({
      success: true,
      ids: ["flashcard-1"],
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

  it("does not refetch decks or reset the selected folder on rerender with the same ids", async () => {
    const ids = ["flashcard-1"];

    await act(async () => {
      renderDialog(ids);
    });

    await act(async () => {});

    expect(getDecksMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      getCombobox().click();
    });

    const deckOption = getCommandItems().find((item) =>
      item.textContent?.includes("Languages › Spanish › Verbs"),
    );

    expect(deckOption).toBeTruthy();

    await act(async () => {
      deckOption?.click();
    });

    expect(getCombobox().textContent).toContain("Languages › Spanish › Verbs");

    await act(async () => {
      renderDialog(ids);
    });

    await act(async () => {});

    expect(getDecksMock).toHaveBeenCalledTimes(1);
    expect(getCombobox().textContent).toContain("Languages › Spanish › Verbs");
  });

  it("creates a missing folder inline, selects it, and moves into it", async () => {
    createFolderMock.mockResolvedValue({ success: true, folderId: "deck-3" });

    await act(async () => {
      renderDialog(["flashcard-1"]);
    });
    await act(async () => {
      getCombobox().click();
    });
    await act(async () => {
      setInputValue(getSearchInput(), "Chemistry");
    });

    getDecksMock.mockResolvedValue([...folders, createdFolder]);
    const createOption = getCommandItems().find(
      (item) => item.textContent === "Create Chemistry",
    );
    expect(createOption).toBeTruthy();

    await act(async () => {
      createOption?.click();
    });

    expect(createFolderMock).toHaveBeenCalledWith({
      name: "Chemistry",
    });
    expect(getCombobox().textContent).toContain("Chemistry");

    const form = document.body.querySelector("form");
    await act(async () => {
      form?.requestSubmit();
    });

    expect(bulkMoveFlashcardsMock).toHaveBeenCalledWith({
      ids: ["flashcard-1"],
      folderId: "deck-3",
    });
  });
});
