"use client";

import type { UseChatHelpers } from "@ai-sdk/react";
import { createContext, useContext } from "react";
import type { DocumentEditControls } from "@/components/assistant/document-editor-types";
import type { FlashcardProposalControls } from "@/components/assistant/use-flashcard-proposals";
import type {
  FlashcardEditsOutput,
  NativeFlashcardDraft,
} from "@/features/assistant/edit-contract";
import type {
  FlashcardEditField,
  FlashcardTextField,
} from "@/features/assistant/edit-fields";
import type { StudyContext } from "@/features/assistant/study-context";
import type { AssistantUIMessage } from "@/features/assistant/types";
import type { RichTextDocument } from "@/lib/editor/document";

/** An accepted suggestion, applied to the unsaved draft. */
export type FlashcardDraftChange =
  | { field: FlashcardTextField; content: RichTextDocument }
  | { field: "folder"; path: string };

export interface ActiveFlashcardEditor {
  sessionId: string;
  snapshot: () => NativeFlashcardDraft;
  /** The highest question number the card ever had; new blanks come after it. */
  lastPart: () => number;
  apply: (change: FlashcardDraftChange) => void;
  /** The listed folder matching a path, ignoring case, as it is spelled. */
  findFolderPath: (path: string) => string | undefined;
  available: () => boolean;
}

export interface PendingFlashcardField {
  original: RichTextDocument;
  replacement: RichTextDocument;
}

/** A suggested folder; `isNew` paths are created when the card is saved. */
export interface PendingFlashcardFolder {
  original: string | undefined;
  replacement: string;
  isNew: boolean;
}

export interface PendingFlashcardEdits {
  toolCallId: string;
  sessionId: string;
  fields: Partial<Record<FlashcardTextField, PendingFlashcardField>> & {
    folder?: PendingFlashcardFolder;
  };
  outcomes: FlashcardEditsOutput;
}

export interface AssistantWorkspace {
  chat: UseChatHelpers<AssistantUIMessage>;
  documents: DocumentEditControls;
  composerDraft: string;
  setComposerDraft: (draft: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Open the panel if needed and move focus to the composer. */
  openComposer: () => void;
  composerFocusRequest: number;
  registerHost: (host: HTMLElement) => () => void;
  /** Most recently mounted header launcher; focus returns to it on minimize. */
  inlineLauncher: HTMLButtonElement | null;
  registerInlineLauncher: (button: HTMLButtonElement) => () => void;
  registerPortalTarget: (
    target: HTMLElement,
    fallback: HTMLElement,
  ) => () => void;
  context: StudyContext | null;
  /** Front assisted during the current review attempt before reveal. */
  assistedRecallFront: string | null;
  clearAssistedRecall: () => void;
  registerContext: (
    snapshot: () => StudyContext | null,
    clearSelection?: () => void,
  ) => () => void;
  /** Drop the active surface's selection, falling back to its wider context. */
  clearContextSelection: () => void;
  refreshContext: () => void;
  editor: ActiveFlashcardEditor | null;
  register: (editor: ActiveFlashcardEditor) => () => void;
  pending: PendingFlashcardEdits | null;
  decide: (field: FlashcardEditField, accept: boolean) => void;
  /** New cards the assistant proposed in chat, under review there. */
  proposals: FlashcardProposalControls;
  send: (text?: string) => Promise<boolean>;
  /** Learning support is off until new chat, reload, or `setBypassLearning(false)`. */
  bypassLearning: boolean;
  setBypassLearning: (bypass: boolean) => void;
  reset: () => void;
  notice: string | null;
}

export const AssistantWorkspaceContext =
  createContext<AssistantWorkspace | null>(null);

/** Access the shared conversation when mounted in the authenticated shell.
 * @example const workspace = useAssistantWorkspace();
 */
export function useAssistantWorkspace(): AssistantWorkspace | null {
  return useContext(AssistantWorkspaceContext);
}
