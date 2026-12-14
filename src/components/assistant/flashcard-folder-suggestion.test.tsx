import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editFlashcard } from "@/app/actions/flashcards";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { AssistantWorkspaceProvider } from "@/components/assistant/assistant-workspace-provider";
import { ReviewCardEditor } from "@/components/flashcards/review/review-card-editor";
import { QueryProvider } from "@/components/shared/query-provider";
import type { FlashcardReviewEntity } from "@/features/flashcard-review/types";
import type { FolderOption } from "@/features/folders/types";
import { testDocument } from "@/test/document";
import { FakeFlashcardEditChat } from "@/test/fake-flashcard-edit-chat";
import "@/components/assistant/flashcard-draft-content";
import { settleAsyncWork } from "@/test/settle-async-work";

vi.mock("@/app/actions/flashcards", () => ({ editFlashcard: vi.fn() }));
vi.mock("@/components/shared/lazy-tiptap-editor", () => ({
  LazyTiptapEditor: ({ id }: { id?: string }) => <div data-testid={id} />,
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

let loadFolders: () => Promise<FolderOption[]>;
const folders = [
  { id: "folder-1", name: "CS", path: "CS" },
  { id: "folder-2", name: "Math", path: "Math" },
] as FolderOption[];

vi.mock("@/lib/read-api/folders", () => ({
  fetchFolderOptions: () => loadFolders(),
}));

function makeCard(): FlashcardReviewEntity {
  return {
    id: "card-1",
    front: testDocument("<p>Name the OOP principles</p>"),
    back: testDocument("<p>Encapsulation</p>"),
    folderId: "folder-1",
    userId: "user-1",
  } as unknown as FlashcardReviewEntity;
}

function renderSession(content: ReactNode, footer: ReactNode) {
  return (
    <>
      {content}
      <footer>{footer}</footer>
    </>
  );
}

function AskAssistant() {
  const workspace = useAssistantWorkspace();
  return (
    <>
      <button type="button" onClick={() => void workspace?.send("move it")}>
        Ask
      </button>
      <output>{workspace?.notice}</output>
    </>
  );
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  loadFolders = async () => folders;
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  vi.clearAllMocks();
});

function button(label: string): HTMLButtonElement {
  const match = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent === label,
  );
  if (!match) throw new Error(`No button "${label}"`);
  return match;
}

describe("assistant folder suggestions", () => {
  let transport: FakeFlashcardEditChat;

  async function renderWithAssistant(onClose = vi.fn()) {
    transport = new FakeFlashcardEditChat();
    await act(async () =>
      root.render(
        <QueryProvider>
          <AssistantWorkspaceProvider transport={transport}>
            <AskAssistant />
            <ReviewCardEditor
              card={makeCard()}
              onSaved={vi.fn()}
              onClose={onClose}
              renderSession={renderSession}
            />
          </AssistantWorkspaceProvider>
        </QueryProvider>,
      ),
    );
    await vi.waitFor(() => expect(container.textContent).toContain("CS"));
    return { onClose };
  }

  async function ask(folder: string) {
    transport.replacements = { folder };
    await act(async () => {
      button("Ask").click();
      await settleAsyncWork();
    });
  }

  it("sends the card's folder and saves an accepted new path for creation", async () => {
    vi.mocked(editFlashcard).mockResolvedValue({
      success: true,
      flashcard: { ...makeCard(), folderId: "folder-3" },
    } as Awaited<ReturnType<typeof editFlashcard>>);
    await renderWithAssistant();

    await ask("CS :: OOP");

    expect(transport.requests[0]?.body).toMatchObject({
      draft: { folderPath: "CS" },
    });
    expect(container.textContent).toContain(
      "New folder, created when you save",
    );
    await act(async () => button("Accept folder").click());
    expect(container.textContent).toContain("CS › OOP");
    await act(async () => button("Save").click());

    await vi.waitFor(() =>
      expect(editFlashcard).toHaveBeenCalledWith(
        expect.objectContaining({ folderId: "", newFolderPath: "CS::OOP" }),
      ),
    );
  });

  it("moves to an existing folder matched without case", async () => {
    vi.mocked(editFlashcard).mockResolvedValue({
      success: true,
      flashcard: { ...makeCard(), folderId: "folder-2" },
    } as Awaited<ReturnType<typeof editFlashcard>>);
    await renderWithAssistant();

    await ask("math");
    expect(container.textContent).not.toContain("New folder");
    await act(async () => button("Accept folder").click());
    await act(async () => button("Save").click());

    await vi.waitFor(() => expect(editFlashcard).toHaveBeenCalled());
    const saved = vi.mocked(editFlashcard).mock.calls[0]?.[0];
    expect(saved).toMatchObject({ folderId: "folder-2" });
    expect(saved?.newFolderPath).toBeUndefined();
  });

  it("creates nothing when an accepted new folder is discarded with the edit", async () => {
    await renderWithAssistant();

    await ask("CS::OOP");
    await act(async () => button("Accept folder").click());
    await act(async () => button("Cancel").click());

    expect(editFlashcard).not.toHaveBeenCalled();
  });

  it("waits for the folder list before asking about the card", async () => {
    let finishLoading: (list: FolderOption[]) => void = () => {};
    loadFolders = () =>
      new Promise((resolve) => {
        finishLoading = resolve;
      });
    transport = new FakeFlashcardEditChat();
    await act(async () =>
      root.render(
        <QueryProvider>
          <AssistantWorkspaceProvider transport={transport}>
            <AskAssistant />
            <ReviewCardEditor
              card={makeCard()}
              onSaved={vi.fn()}
              onClose={vi.fn()}
              renderSession={renderSession}
            />
          </AssistantWorkspaceProvider>
        </QueryProvider>,
      ),
    );

    await ask("Math");
    expect(transport.requests).toHaveLength(0);
    expect(container.textContent).toContain("loading to finish");

    await act(async () => finishLoading(folders));
    await vi.waitFor(() =>
      expect(
        container.querySelector("button[aria-haspopup]")?.textContent,
      ).toContain("CS"),
    );
    await ask("Math");
    expect(transport.requests[0]?.body).toMatchObject({
      draft: { folderPath: "CS" },
    });
    expect(container.textContent).not.toContain("New folder");
  });
});
