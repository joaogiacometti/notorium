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
  availableGuides,
  guideSelectionSchema,
  guideText,
  loadedGuides,
  loadedGuidesSchema,
} from "@/features/assistant/guides";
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
 * route stays write-free. `searchLibrary`, `listFolders`, and `loadGuide` run
 * on the server and only read, through injected user-bound functions. Proposal tools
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
  const { draft, documentDraft, context, messages, bypassLearning } = drafts;
  const usable = availableGuides({ bypassLearning });
  // Guides loaded earlier in the chat or by this reply; card proposals wait
  // for the flashcards guide, so cards always follow its rules.
  const loaded = loadedGuides(messages);
  const flashcardsGuideLoaded: EditGuard<unknown> = () =>
    loaded.has("flashcards")
      ? []
      : [
          'The flashcards guide is not loaded; expected a loadGuide call with "flashcards" first, then this call again',
        ];
  const note = documentDraft?.kind === "note" ? documentDraft : undefined;
  const review = context?.kind === "review" ? context : undefined;
  return {
    proposeNoteEdits: tool({
      description:
        "Propose requested changes to the current note draft, including conversational follow-ups. Target visible content only and preserve everything else. Send one concrete proposal for review in the document; acceptance enters normal autosave, while discarded, skipped, or stale proposals are unapplied. Block ids are internal to this tool; chat refers to content by its text.",
      inputSchema: guardEditSchema(
        noteEditsInputSchema,
        guardsFor(note, findNoteEditProblems),
      ),
      outputSchema: documentEditsOutputSchema,
    }),
    proposeFlashcardEdits: tool({
      description:
        "Propose requested front, back, or folder changes to the current flashcard draft, including conversational follow-ups. Target this draft only when the request refers to it. Follow the flashcards guide, loaded in an earlier step with loadGuide (not in parallel). Send only changed fields in one call for per-field review inside the editor. Acceptance changes the unsaved draft; discarded, skipped, or stale fields remain unapplied.",
      inputSchema: guardEditSchema(flashcardEditsInputSchema, [
        flashcardsGuideLoaded,
        ...guardsFor(draft, findFlashcardEditProblems),
      ]),
      outputSchema: flashcardEditsOutputSchema,
    }),
    proposeFlashcards: tool({
      description:
        "Propose new flashcards only when the user asks to create cards (including confirming an offer or correcting cards proposed earlier). Never call it when the user is only asking whether a card exists, searching their library, or asking a question—answer in chat instead. Proposed cards appear in chat, where the user keeps or leaves out each card, edits it, and creates the ones kept. Use it for every request for new cards, whether from the conversation, open material, or a topic, whatever editor is open; proposeFlashcardEdits changes only the card open in the editor. Write the cards by the flashcards guide, loaded in an earlier step with loadGuide (not in parallel). Send every card in one call, with a folder chosen from listFolders. Only created outcomes mean a card was saved; dismissed and skipped cards were not.",
      inputSchema: guardEditSchema(flashcardProposalInputSchema, [
        flashcardsGuideLoaded,
        (input) => findFlashcardProposalProblems(input, { review, draft }),
      ]),
      outputSchema: flashcardProposalOutputSchema,
    }),
    searchLibrary: tool({
      description:
        "Search the user's library when asked to find their material or whether they have a note or card on a topic, and only then, at most once per reply. Keyword matching ignores case and accents and tolerates small typos; it matches words, not meaning. Returns short excerpts, already linked in chat: answer the user's question in chat and summarize relevant hits briefly as excerpts of longer documents, leaving the links to the chat. No hits—or no matching hit—means these terms did not match, not proof the topic is absent and not a request to create cards. Read-only; no review is needed.",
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
        "List the user's folder paths. Call it before saying which folder material belongs in or proposing a card's folder: folder names come only from this list, and the current folder is not automatically the best fit. At most once per reply. Read-only; no review is needed.",
      inputSchema: listFoldersInputSchema,
      outputSchema: listFoldersOutputSchema,
      execute: () => reads.listFolders(),
      toModelOutput: ({ output }) => ({
        type: "text",
        value: formatFolderPathsForModel(output),
      }),
    }),
    loadGuide: tool({
      description:
        'Load guides with the rules for a kind of task, before acting on it: "teaching" whenever the user wants to learn or understand something, is working on a problem, or answers a question you asked, for explaining, checking understanding, and giving hints; "flashcards" for writing, editing, or giving feedback on cards; "learning summary" for summarizing what the user studied. Load every guide the reply needs in one call; loaded guides stay in the conversation. Direct requests such as quick facts, finding material, and note edits need none. Read-only; no review is needed.',
      inputSchema: guideSelectionSchema,
      outputSchema: loadedGuidesSchema,
      execute: ({ guides: requested }) => {
        const guides = [...new Set(requested)].filter(
          (name) => usable.includes(name) && !loaded.has(name),
        );
        for (const name of guides) loaded.add(name);
        return { guides };
      },
      // The text comes from the server on every turn, never from the stored
      // output a client sends back with the history, and only for guides this
      // chat can still use (teaching drops out once learning support is off).
      toModelOutput: ({ output }) => ({
        type: "text",
        value: guideText(output.guides.filter((name) => usable.includes(name))),
      }),
    }),
    showAnswerChoices: tool({
      description:
        "Show a question with clickable answers. Use it only when the user asks for options or has already been unable to answer a free-text question on the idea; first checks of an idea are free-text questions in chat, because producing an answer teaches more than recognizing one. The question goes here and is shown to the user, so send it without chat text unless a prerequisite must be explained first, and keep the question itself out of chat. Call once as the end of the reply, keeping the correct option hidden. The selected option arrives as the next user message; evaluate it before moving on.",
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

type EditableDrafts = Partial<
  Pick<AssistantChatRequest, "draft" | "documentDraft" | "context" | "messages">
> & { bypassLearning?: boolean };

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
 * Expose card proposals, search, folders, guides, answer choices unless
 * learning support is off, and only the editor supported by
 * current context. Completed one-shot tools are hidden by the streaming layer.
 * @example selectAssistantActiveTools({}); // proposals, search, folders, guides, answer choices
 */
export function selectAssistantActiveTools(
  context: EditableDrafts,
): Array<keyof ReturnType<typeof buildAssistantTools>> {
  const base: Array<keyof ReturnType<typeof buildAssistantTools>> = [
    "proposeFlashcards",
    "searchLibrary",
    "listFolders",
    "loadGuide",
  ];
  if (!context.bypassLearning) base.push("showAnswerChoices");
  if (context.draft) return [...base, "proposeFlashcardEdits"];
  if (context.documentDraft?.kind === "note")
    return [...base, "proposeNoteEdits"];
  return base;
}
