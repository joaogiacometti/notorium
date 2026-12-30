import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CreateFlashcardForm } from "@/components/flashcards/dialogs/create-flashcard-form";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";
import { testDocument } from "@/test/document";
import { waitForReact } from "@/test/wait-for-react";

const similarCards = vi.hoisted(() => ({
  current: [] as { id: string; frontText: string; folderPath: string }[],
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchSimilarFlashcards: async () => similarCards.current,
  fetchFlashcardsManagePage: vi.fn(),
}));

const editorCallbacks = new Map<string, (pending: boolean) => void>();

vi.mock("@/components/shared/lazy-tiptap-editor", () => ({
  LazyTiptapEditor: ({
    id,
    onImageUploadPendingChange,
  }: {
    id?: string;
    onImageUploadPendingChange?: (pending: boolean) => void;
  }) => {
    if (id) {
      editorCallbacks.set(id, onImageUploadPendingChange ?? (() => {}));
    }

    return <div data-testid={id} />;
  },
}));

function Harness({
  folders = [],
  onCreateFolder,
  onSubmit = async () => {},
  isDuplicate = false,
  front = "",
  isSubmitting = false,
}: Readonly<{
  isDuplicate?: boolean;
  front?: string;
  isSubmitting?: boolean;
  folders?: FolderOption[];
  onCreateFolder?: (name: string) => Promise<boolean>;
  onSubmit?: (values: FlashcardFormValues) => Promise<void>;
}>) {
  const form = useForm<FlashcardFormValues>({
    defaultValues: {
      folderId: "",
      type: "basic",
      occlusion: null,
      front: testDocument(front),
      back: testDocument(""),
      speakFront: false,
    },
  });

  // The form's similar-cards hint reads through the app's query cache.
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <CreateFlashcardForm
        open
        form={form}
        formId="form-create-flashcard"
        folders={folders}
        onCreateFolder={onCreateFolder}
        onSubmit={onSubmit}
        isSubmitting={isSubmitting}
        duplicateFrontMessage={
          isDuplicate ? "A flashcard with this front already exists." : null
        }
        onTypeChange={(type) => form.setValue("type", type)}
        keepOptions={{
          keepFrontAfterSubmit: false,
          onKeepFrontAfterSubmitChange: () => {},
          keepBackAfterSubmit: false,
          onKeepBackAfterSubmitChange: () => {},
        }}
      />
    </QueryClientProvider>
  );
}

function getFolderOption(name: string): FolderOption {
  const now = new Date();
  return {
    id: name.toLowerCase(),
    name,
    path: name,
    parentFolderId: null,
    userId: "user-1",
    createdAt: now,
    updatedAt: now,
  };
}

function setInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  valueSetter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("CreateFlashcardForm", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    editorCallbacks.clear();
    similarCards.current = [];
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
  });

  it("shows only what the chosen type has", async () => {
    await act(async () => root.render(<Harness />));
    const fields = () => ({
      editors: Array.from(
        container.querySelectorAll('[data-testid^="form-create-flashcard-"]'),
        (editor) => (editor as HTMLElement).dataset.testid?.split("-").at(-1),
      ),
      kept: Array.from(
        container.querySelectorAll('label[for*="-keep-"]'),
        (label) => label.textContent,
      ),
    });
    const choose = async (label: string) => {
      const trigger = container.querySelector<HTMLElement>(
        "#form-create-flashcard-type",
      );
      await act(async () => {
        trigger?.focus();
        trigger?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
        );
      });
      const option = Array.from(
        document.querySelectorAll<HTMLElement>('[role="option"]'),
      ).find((item) => item.textContent === label);
      await act(async () => {
        option?.focus();
        option?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
        );
      });
    };

    expect(fields()).toEqual({
      editors: ["front", "back"],
      kept: ["Keep front", "Keep back"],
    });
    await choose("Cloze");
    expect(fields()).toEqual({ editors: ["front"], kept: ["Keep text"] });
    await choose("Image occlusion");
    expect(fields()).toEqual({ editors: [], kept: [] });
    await waitForReact(() =>
      expect(container.textContent).toContain("Drop or paste a picture"),
    );
  });

  it("shows a save-time duplicate error inline while allowing a retry", async () => {
    await act(async () => root.render(<Harness isDuplicate />));
    expect(container.textContent).toContain(
      "A flashcard with this front already exists.",
    );
    const button = container.querySelector(
      'button[form="form-create-flashcard"]',
    ) as HTMLButtonElement;
    expect(button.disabled).toBe(false);
  });

  it("disables submit while either editor is uploading an image", async () => {
    await act(async () => {
      root.render(<Harness />);
    });

    const button = container.querySelector(
      'button[form="form-create-flashcard"]',
    ) as HTMLButtonElement;
    expect(button.disabled).toBe(false);

    await act(async () => {
      editorCallbacks.get("form-create-flashcard-front")?.(true);
    });

    expect(button.disabled).toBe(true);

    await act(async () => {
      editorCallbacks.get("form-create-flashcard-back")?.(true);
      editorCallbacks.get("form-create-flashcard-front")?.(false);
    });

    expect(button.disabled).toBe(true);

    await act(async () => {
      editorCallbacks.get("form-create-flashcard-back")?.(false);
    });

    expect(button.disabled).toBe(false);
  });

  it("does not render discard confirmation in embedded form mode", async () => {
    await act(async () => {
      root.render(<Harness />);
    });

    expect(document.body.textContent).not.toContain("Discard changes?");
  });

  it("renders the deck selector while decks are still loading", async () => {
    await act(async () => {
      root.render(<Harness folders={[]} />);
    });

    const deckSelect = container.querySelector(
      "#form-create-flashcard-folder",
    ) as HTMLButtonElement;

    expect(deckSelect).not.toBeNull();
    expect(deckSelect.disabled).toBe(true);
    expect(deckSelect.textContent).toContain("Select a folder");
  });

  it("creates a folder from the filtered create row", async () => {
    const onCreateFolder = vi.fn().mockResolvedValue(true);
    await act(async () => {
      root.render(
        <Harness
          folders={[getFolderOption("CS")]}
          onCreateFolder={onCreateFolder}
        />,
      );
    });

    const folderSelect = container.querySelector(
      "#form-create-flashcard-folder",
    ) as HTMLButtonElement;
    expect(folderSelect.disabled).toBe(false);

    await act(async () => {
      folderSelect.click();
    });

    const searchInput = document.body.querySelector(
      'input[placeholder="Search folders by path"]',
    ) as HTMLInputElement;
    await act(async () => {
      setInputValue(searchInput, "Biology");
    });

    const createItem = Array.from(
      document.body.querySelectorAll('[data-slot="command-item"]'),
    ).find((item) => item.textContent?.includes("Create Biology"));
    expect(createItem).toBeDefined();

    await act(async () => {
      (createItem as HTMLElement).click();
    });

    expect(onCreateFolder).toHaveBeenCalledWith("Biology");
  });

  it("submits the card opted into reading its front aloud", async () => {
    const submitted: FlashcardFormValues[] = [];
    await act(async () => {
      root.render(
        <Harness onSubmit={async (values) => void submitted.push(values)} />,
      );
    });

    const speakToggle = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Read front aloud in review"]',
    );
    expect(speakToggle?.getAttribute("aria-pressed")).toBe("false");
    await act(async () => speakToggle?.click());
    expect(speakToggle?.getAttribute("aria-pressed")).toBe("true");
    await act(async () => {
      container
        .querySelector("form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });

    expect(submitted).toEqual([expect.objectContaining({ speakFront: true })]);
  });

  it("does not list the card being saved as a similar card", async () => {
    // Saving refreshes card reads, so the check would find the new card.
    similarCards.current = [
      {
        id: "new",
        frontText: "What does DNS resolve?",
        folderPath: "Networks",
      },
    ];
    const front = "<p>What does DNS resolve?</p>";
    await act(async () => root.render(<Harness front={front} />));
    await waitForReact(() =>
      expect(container.textContent).toContain("1 similar card"),
    );

    await act(async () => root.render(<Harness front={front} isSubmitting />));

    expect(container.textContent).not.toContain("similar card");
  });
});
