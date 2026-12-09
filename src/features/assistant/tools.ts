import { type InferUITools, tool } from "ai";
import { answerChoicesSchema } from "@/features/assistant/answer-choices-contract";
import {
  documentEditsOutputSchema,
  noteEditsInputSchema,
} from "@/features/assistant/document-edit-contract";
import {
  flashcardEditsInputSchema,
  flashcardEditsOutputSchema,
} from "@/features/assistant/edit-contract";
import {
  type EditGuard,
  guardEditSchema,
} from "@/features/assistant/edit-guards";
import { findFlashcardEditProblems } from "@/features/assistant/flashcard-edit-rules";
import {
  flashcardProposalInputSchema,
  flashcardProposalOutputSchema,
} from "@/features/assistant/flashcard-proposal-contract";
import { findFlashcardProposalProblems } from "@/features/assistant/flashcard-proposal-rules";
import {
  formatFolderPathsForModel,
  type ListFoldersOutput,
  listFoldersInputSchema,
  listFoldersOutputSchema,
} from "@/features/assistant/folder-list-contract";
import {
  formatLibraryHitsForModel,
  type LibrarySearchInput,
  type LibrarySearchOutput,
  librarySearchInputSchema,
  librarySearchOutputSchema,
} from "@/features/assistant/library-search-contract";
import { findNoteEditProblems } from "@/features/assistant/note-edit-rules";
import type { AssistantChatRequest } from "@/features/assistant/validation";

/** Runs one `searchLibrary` call for the current user; injected by the service. */
export type LibrarySearchFunction = (
  input: LibrarySearchInput,
) => Promise<LibrarySearchOutput>;

/** Lists the current user's folder paths; injected by the service. */
export type ListFoldersFunction = () => Promise<ListFoldersOutput>;

/** Server-run reads, bound to the current user by the service. */
export interface AssistantReads {
  searchLibrary: LibrarySearchFunction;
  listFolders: ListFoldersFunction;
}

/**
 * Study assistant tools. The proposal tools have no `execute`: the call ends
 * the reply and the chat or the open editor shows the cards or edits for the
 * user to accept, so nothing is written without the user's click and the
 * route stays write-free. `searchLibrary` and `listFolders` run on the
 * server and only read, through injected user-bound functions. Proposal tools
 * check calls in code (see edit-guards.ts), so the model corrects a rejected
 * call itself.
 *
 * @example
 * streamChatResponse({ ...options, tools: buildAssistantTools(reads, { documentDraft }) });
 */
export function buildAssistantTools(
  reads: AssistantReads,
  drafts: EditableDrafts = {},
) {
  const { draft, documentDraft, context } = drafts;
  const note = documentDraft?.kind === "note" ? documentDraft : undefined;
  const review = context?.kind === "review" ? context : undefined;
  return {
    proposeNoteEdits: tool({
      description:
        "Propose requested changes to the current note draft, including conversational follow-ups. Questions stay in chat. Target visible content only and preserve everything else. Send one concrete proposal for review in the document; acceptance enters normal autosave, while discarded, skipped, or stale proposals are unapplied. Block ids are internal; never mention them in chat.",
      inputSchema: guardEditSchema(
        noteEditsInputSchema,
        guardsFor(note, findNoteEditProblems),
      ),
      outputSchema: documentEditsOutputSchema,
    }),
    proposeFlashcardEdits: tool({
      description:
        "Propose requested front, back, or folder changes to the current flashcard draft, including conversational follow-ups. Target this draft only when the request refers to it. Questions stay in chat. Send only changed fields in one call for per-field review inside the editor. Acceptance changes the unsaved draft; discarded, skipped, or stale fields remain unapplied.",
      inputSchema: guardEditSchema(
        flashcardEditsInputSchema,
        guardsFor(draft, findFlashcardEditProblems),
      ),
      outputSchema: flashcardEditsOutputSchema,
    }),
    proposeFlashcards: tool({
      description:
        "Propose new flashcards. They appear in chat, where the user keeps or leaves out each card, edits it, and creates the ones kept. Use it for every request for new cards, whether from the conversation, open material, or a topic, and to correct cards proposed earlier, whatever editor is open; proposeFlashcardEdits only changes the card open in the editor. Send every card in one call. With no count given, write one card per key idea of the request, adding a card on why or how it works, or one applying it, only for the most important ideas. Call listFolders first to choose the folder. Only created outcomes mean a card was saved; dismissed and skipped cards were not.",
      inputSchema: guardEditSchema(flashcardProposalInputSchema, [
        (input) => findFlashcardProposalProblems(input, { review, draft }),
      ]),
      outputSchema: flashcardProposalOutputSchema,
    }),
    searchLibrary: tool({
      description:
        "Search the user's library only when asked to find their own material, at most once per reply. Keyword matching ignores case and accents and tolerates small typos; it does not match by meaning. Returns short excerpts, already linked in chat. Summarize them briefly without repeating links or claiming to read full documents. No hits means these terms did not match, not proof the topic is absent. Read-only; no review is needed.",
      inputSchema: librarySearchInputSchema,
      outputSchema: librarySearchOutputSchema,
      execute: (input) => reads.searchLibrary(input),
      toModelOutput: ({ output }) => ({
        type: "text",
        value: formatLibraryHitsForModel(output),
      }),
    }),
    listFolders: tool({
      description:
        "List the user's folder paths. Call it before saying which folder material belongs in or proposing a card's folder; never guess folder names. At most once per reply. Read-only; no review is needed.",
      inputSchema: listFoldersInputSchema,
      outputSchema: listFoldersOutputSchema,
      execute: () => reads.listFolders(),
      toModelOutput: ({ output }) => ({
        type: "text",
        value: formatFolderPathsForModel(output),
      }),
    }),
    showAnswerChoices: tool({
      description:
        "Show a question with clickable answers. The question goes here and is shown to the user, so write no chat text with this call, unless a prerequisite must be explained first; chat text must never ask or restate the question. Use it only when the user asks for options or has already been unable to answer a free-text question on the idea. Never use it for a first check of an idea: producing an answer teaches more than recognizing one, so those are free-text questions in chat. Call once as the end of the reply. Do not reveal the correct option. The selected option arrives as the next user message; evaluate it before moving on.",
      inputSchema: answerChoicesSchema,
      outputSchema: answerChoicesSchema,
      execute: (input) => input,
      toModelOutput: () => ({
        type: "text",
        value:
          "The question and choices are displayed. Wait for the user's response; do not add text or another question.",
      }),
    }),
  };
}

type EditableDrafts = Pick<
  AssistantChatRequest,
  "draft" | "documentDraft" | "context"
>;

// Without the material a rule checks against, the tool needs no guard.
function guardsFor<Input, Draft>(
  draft: Draft | undefined,
  findProblems: (input: Input, draft: Draft) => string[],
): EditGuard<Input>[] {
  return draft ? [(input) => findProblems(input, draft)] : [];
}

export type AssistantTools = InferUITools<
  ReturnType<typeof buildAssistantTools>
>;

/**
 * Expose card proposals, search, folders, answer choices unless learning
 * support is off, and only the editor supported by current context.
 * Completed one-shot tools are hidden by the streaming layer.
 * @example selectAssistantActiveTools({}); // proposals, search, folders, answer choices
 */
export function selectAssistantActiveTools(
  context: Pick<AssistantChatRequest, "draft" | "documentDraft"> & {
    bypassLearning?: boolean;
  },
): Array<keyof ReturnType<typeof buildAssistantTools>> {
  const base: Array<keyof ReturnType<typeof buildAssistantTools>> = [
    "proposeFlashcards",
    "searchLibrary",
    "listFolders",
  ];
  if (!context.bypassLearning) base.push("showAnswerChoices");
  if (context.draft) return [...base, "proposeFlashcardEdits"];
  if (context.documentDraft?.kind === "note")
    return [...base, "proposeNoteEdits"];
  return base;
}
