import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ChatTransport, UIMessageChunk } from "ai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantMessageList } from "@/components/assistant/assistant-message-list";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { AssistantWorkspaceProvider } from "@/components/assistant/assistant-workspace-provider";
import type { FlashcardProposalInput } from "@/features/assistant/flashcard-proposal-contract";
import type { AssistantUIMessage } from "@/features/assistant/types";
import type {
  CreateFlashcardsResult,
  SimilarFlashcard,
} from "@/features/flashcards/types";
import type {
  CreateFlashcardsForm,
  FlashcardFormValues,
} from "@/features/flashcards/validation";
import type { FolderOption } from "@/features/folders/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { clozeAnswers } from "@/lib/editor/cloze";
import { documentText, type RichTextDocument } from "@/lib/editor/document";
import { testDocument } from "@/test/document";
import { reportScroll, stubResizeObservers } from "@/test/fake-scroll";
import { settleAsyncWork } from "@/test/settle-async-work";

type ChatRequest = Parameters<
  ChatTransport<AssistantUIMessage>["sendMessages"]
>[0];

/** The assistant route: each reply proposes `proposal`, then follow-ups get text. */
class FakeCardProposalChat implements ChatTransport<AssistantUIMessage> {
  readonly requests: ChatRequest[] = [];
  proposal: FlashcardProposalInput = {
    folder: "Biology",
    cards: [
      { type: "basic", front: "What does ATP store?", back: "Chemical energy" },
      { type: "basic", front: "Where is most ATP made?", back: "Mitochondria" },
      {
        type: "basic",
        front: "Why does ATP release energy?",
        back: "Its phosphate bonds",
      },
    ],
  };

  /** Ends the first reply while the proposal is still arriving, as Stop does. */
  stopsMidProposal = false;

  async sendMessages(
    request: ChatRequest,
  ): Promise<ReadableStream<UIMessageChunk>> {
    this.requests.push(request);
    const first = this.requests.length === 1;
    const input = this.proposal;
    const stops = this.stopsMidProposal;
    return new ReadableStream({
      start(controller) {
        controller.enqueue({ type: "start" });
        if (first && stops) {
          controller.enqueue({
            type: "tool-input-start",
            toolCallId: "cards-1",
            toolName: "proposeFlashcards",
          });
          controller.close();
          return;
        }
        if (first) {
          controller.enqueue({
            type: "tool-input-available",
            toolCallId: "cards-1",
            toolName: "proposeFlashcards",
            input,
          });
        } else {
          controller.enqueue({ type: "text-start", id: "t" });
          controller.enqueue({ type: "text-delta", id: "t", delta: "Done." });
          controller.enqueue({ type: "text-end", id: "t" });
        }
        controller.enqueue({ type: "finish" });
        controller.close();
      },
    });
  }

  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }

  /** What the model is told happened to the proposed cards. */
  outcomesSent(): unknown {
    const part = this.requests
      .at(-1)
      ?.messages.flatMap((message) => message.parts)
      .find((part) => part.type === "tool-proposeFlashcards");
    return part && "output" in part ? part.output : undefined;
  }
}

/** The card-creation Server Action. */
class FakeFlashcardWrites {
  readonly batches: CreateFlashcardsForm[] = [];
  result: CreateFlashcardsResult = { success: true, flashcards: [] };
  /** While set, saves wait for it, as a slow write does. */
  pending: Promise<void> | null = null;

  async createFlashcards(
    data: CreateFlashcardsForm,
  ): Promise<CreateFlashcardsResult> {
    this.batches.push(data);
    await this.pending;
    return this.result;
  }
}

const fakes = vi.hoisted(() => ({
  writes: null as FakeFlashcardWrites | null,
  folders: [] as FolderOption[],
  folderLoads: 0,
  similar: [] as SimilarFlashcard[],
}));

vi.mock("@/app/actions/flashcards", () => ({
  createFlashcards: (data: CreateFlashcardsForm) =>
    fakes.writes?.createFlashcards(data),
}));
vi.mock("@/lib/read-api/folders", () => ({
  fetchFolderOptions: async () => {
    fakes.folderLoads += 1;
    return fakes.folders;
  },
  fetchFolderDeletionSummary: vi.fn(),
}));
vi.mock("@/lib/read-api/flashcards", () => ({
  fetchSimilarFlashcards: async () => fakes.similar,
  fetchFlashcardsManagePage: vi.fn(),
}));
// Read-only faces as plain text; the editor itself is not under test.
vi.mock("@/components/shared/tiptap-renderer", () => ({
  TiptapRenderer: ({ content }: { content: RichTextDocument }) => (
    <p>{documentText(content)}</p>
  ),
}));
// The full editor saves the draft it was opened with, front rewritten.
vi.mock("@/components/flashcards/dialogs/lazy-create-flashcard-dialog", () => ({
  LazyCreateFlashcardDialog: ({
    open,
    draft,
    folderId,
    save,
  }: {
    open: boolean;
    draft?: FlashcardFormValues;
    folderId?: string;
    save: (values: FlashcardFormValues) => Promise<unknown>;
  }) =>
    open && draft ? (
      <button
        type="button"
        onClick={() =>
          void save({
            ...draft,
            folderId: folderId ?? "",
            front: testDocument("Edited front?"),
          })
        }
      >
        Save edit
      </button>
    ) : null,
}));

function ChatHarness() {
  const workspace = useAssistantWorkspace();
  if (!workspace) return null;
  return (
    <>
      <button type="button" onClick={() => void workspace.send("Make cards")}>
        Send
      </button>
      <AssistantMessageList
        messages={workspace.chat.messages}
        status={workspace.chat.status}
        proposals={workspace.proposals}
      />
    </>
  );
}

describe("cards the assistant proposes in chat", () => {
  let container: HTMLDivElement;
  let root: Root;
  let transport: FakeCardProposalChat;
  let writes: FakeFlashcardWrites;
  let queryClient: QueryClient;

  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    transport = new FakeCardProposalChat();
    writes = new FakeFlashcardWrites();
    fakes.writes = writes;
    fakes.folders = [
      {
        id: "bio",
        name: "Biology",
        path: "Biology",
        parentId: null,
      } as unknown as FolderOption,
    ];
    fakes.similar = [];
    queryClient = new QueryClient();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function settle() {
    await act(async () => {
      await settleAsyncWork(30);
    });
  }

  async function render() {
    await act(async () =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <AssistantWorkspaceProvider transport={transport}>
            <ChatHarness />
          </AssistantWorkspaceProvider>
        </QueryClientProvider>,
      ),
    );
  }

  async function click(label: string, nth = 0) {
    const matches = Array.from(document.body.querySelectorAll("button")).filter(
      (button) =>
        button.textContent?.trim() === label ||
        button.getAttribute("aria-label") === label,
    );
    const target = matches[nth];
    if (!target) throw new Error(`No button "${label}"`);
    await act(async () => target.click());
    await settle();
  }

  async function proposeCards() {
    await render();
    await click("Send");
    await settle();
  }

  const text = () => container.textContent ?? "";
  const faces = () =>
    Array.from(container.querySelectorAll("h3"), (face) => face.textContent);

  /** The reader scrolls from the end of the chat up to earlier messages. */
  async function scrollUpFromEnd(chat: HTMLElement) {
    await reportScroll(chat, { scrollTop: 800 });
    await reportScroll(chat, { scrollTop: 300 });
  }

  it("shows the proposed cards and creates the kept ones together, in the folder named", async () => {
    await proposeCards();
    expect(text()).toContain("Where is most ATP made?");

    await click("Keep card 2");
    await click("Create 2 cards");

    expect(writes.batches).toHaveLength(1);
    const cards = writes.batches[0]?.cards ?? [];
    expect(cards.map((card) => documentText(card.front))).toEqual([
      "What does ATP store?",
      "Why does ATP release energy?",
    ]);
    expect(cards.every((card) => card.folderId === "bio")).toBe(true);
    expect(text()).toContain("Created 2 cards.");

    await click("Send");
    expect(transport.requests).toHaveLength(2);
    expect(transport.outcomesSent()).toEqual({
      outcomes: ["created", "dismissed", "created"],
    });
  });

  it("creates a proposed cloze card with its blanks, shown as its one face", async () => {
    transport.proposal = {
      folder: "Biology",
      cards: [
        { type: "cloze", front: "Most ATP is made in {{mitochondria}}." },
      ],
    };
    await proposeCards();

    expect(faces()).toEqual(["Text"]);
    expect(text()).toContain("Most ATP is made in mitochondria.");

    await click("Create 1 card");

    const [card] = writes.batches[0]?.cards ?? [];
    expect(card?.type).toBe("cloze");
    expect(card && clozeAnswers(card.front, 1)).toEqual(["mitochondria"]);
  });

  it("creates a folder path no folder matches", async () => {
    transport.proposal = { ...transport.proposal, folder: "Biology::Cells" };
    await proposeCards();
    const loadsBefore = fakes.folderLoads;

    await click("Create 3 cards");

    expect(writes.batches[0]?.cards[0]).toMatchObject({
      folderId: "",
      newFolderPath: "Biology::Cells",
    });
    // Folder pickers list the new folder: reloaded now if one is open,
    // otherwise when one next opens.
    const folderOptions = queryClient.getQueryState(libraryKeys.folderOptions);
    expect(
      fakes.folderLoads > loadsBefore || folderOptions?.isInvalidated,
    ).toBe(true);
  });

  it("tells the model about cards created while the next message was sent", async () => {
    let finishSave = () => {};
    writes.pending = new Promise((resolve) => {
      finishSave = resolve;
    });
    await proposeCards();

    await click("Create 3 cards");
    await click("Send");
    await act(async () => finishSave());
    await settle();

    expect(transport.requests).toHaveLength(2);
    expect(transport.outcomesSent()).toEqual({
      outcomes: ["created", "created", "created"],
    });
  });

  it("drops a proposal the user stopped before it arrived", async () => {
    transport.stopsMidProposal = true;
    await proposeCards();

    expect(text()).not.toContain("Drafting flashcards");
    expect(writes.batches).toHaveLength(0);
  });

  it("tells the model undecided cards were not created, and still lets the user create them", async () => {
    await proposeCards();

    await click("Send");
    expect(transport.outcomesSent()).toEqual({
      outcomes: ["skipped", "skipped", "skipped"],
    });
    expect(writes.batches).toHaveLength(0);

    await click("Create 3 cards");
    await click("Send");
    expect(transport.outcomesSent()).toEqual({
      outcomes: ["created", "created", "created"],
    });
  });

  it("dismisses every card", async () => {
    await proposeCards();

    await click("Dismiss");
    await click("Send");

    expect(text()).toContain("Flashcards dismissed.");
    expect(writes.batches).toHaveLength(0);
    expect(transport.outcomesSent()).toEqual({
      outcomes: ["dismissed", "dismissed", "dismissed"],
    });
  });

  it("creates a card as it was edited", async () => {
    await proposeCards();

    await click("Edit card 2");
    await click("Save edit");
    await click("Create 3 cards");

    expect(
      writes.batches[0]?.cards.map((card) => documentText(card.front)),
    ).toEqual([
      "What does ATP store?",
      "Edited front?",
      "Why does ATP release energy?",
    ]);
  });

  it("leaves the chat where the reader scrolled while they review cards, until they send again", async () => {
    await proposeCards();
    const chat = container.querySelector<HTMLElement>("[aria-live]");
    if (!chat) throw new Error("No chat list");
    // Scrolled up from the end to read the first cards.
    await scrollUpFromEnd(chat);
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    await click("Keep card 2");
    await click("Keep card 2");
    await click("Edit card 1");
    await click("Save edit");
    expect(scrollIntoView).not.toHaveBeenCalled();

    await click("Send");
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it("follows cards that fill in after they appear, unless the reader scrolled up", async () => {
    const grow = stubResizeObservers();
    await proposeCards();
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");

    grow();
    expect(scrollIntoView).toHaveBeenCalled();

    // The cards grew again before the follow's scroll event arrived.
    scrollIntoView.mockClear();
    const chat = container.querySelector<HTMLElement>("[aria-live]");
    if (!chat) throw new Error("No chat list");
    await reportScroll(chat, { scrollTop: 500 });
    grow();
    expect(scrollIntoView).toHaveBeenCalled();

    scrollIntoView.mockClear();
    await scrollUpFromEnd(chat);
    grow();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("keeps the list open and marks the cards that could not be created", async () => {
    writes.result = {
      success: false,
      errorCode: "flashcards.duplicateFront",
      failedDrafts: [
        { index: 1, error: { errorCode: "flashcards.duplicateFront" } },
      ],
    };
    await proposeCards();

    await click("Create 3 cards");

    const rows = Array.from(container.querySelectorAll("li"));
    expect(rows[1]?.textContent).toContain("already exists");
    expect(rows[0]?.textContent).not.toContain("already exists");
    expect(text()).not.toContain("Created");
  });

  it("says when a proposed card looks like one the user already has", async () => {
    fakes.similar = [
      { id: "old", frontText: "What does ATP store?", folderPath: "Biology" },
    ];
    await proposeCards();

    expect(text()).toContain("1 similar card");
  });
});
