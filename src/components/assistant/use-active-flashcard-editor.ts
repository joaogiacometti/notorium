"use client";

import { useEffect, useRef } from "react";
import {
  type Path,
  type PathValue,
  type UseFormReturn,
  useWatch,
} from "react-hook-form";
import type { FlashcardDraftChange } from "@/components/assistant/assistant-workspace-context";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { createDraftRevisionCounter } from "@/components/assistant/draft-revision";
import type { NativeFlashcardDraft } from "@/features/assistant/edit-contract";
import {
  type FlashcardFormValues,
  pendingNewFolderPath,
} from "@/features/flashcards/validation";
import { findFolderByPath } from "@/features/folders/paths";
import type { FolderOption } from "@/features/folders/types";
import { documentSnapshot } from "@/lib/editor/document-snapshot";

interface ActiveFlashcardEditorOptions<TValues extends FlashcardFormValues> {
  form: UseFormReturn<TValues>;
  enabled: boolean;
  resetVersion?: number | string;
  /** The highest question number a saved card ever had. */
  lastPart?: number;
  folders?: FolderOption[];
  /** The folder list is still loading; folder suggestions need it. */
  foldersLoading?: boolean;
  blocked: boolean | (() => boolean);
}

/** Register the live form; snapshots are read at send time, never cached props.
 * @example const review = useActiveFlashcardEditor({ form, enabled: open, blocked: false });
 */
export function useActiveFlashcardEditor<TValues extends FlashcardFormValues>(
  options: ActiveFlashcardEditorOptions<TValues>,
) {
  const workspace = useAssistantWorkspace();
  const recordId = useWatch({
    control: options.form.control,
    name: "id" as Path<TValues>,
  }) as string | undefined;
  const workspaceRef = useRef(workspace);
  const optionsRef = useRef(options);
  const sessionRef = useRef("");
  workspaceRef.current = workspace;
  optionsRef.current = options;
  const hasWorkspace = Boolean(workspace);

  useEffect(() => {
    if (!options.enabled || !hasWorkspace || !workspaceRef.current) return;
    const sessionId = crypto.randomUUID();
    sessionRef.current = sessionId;
    const nextRevision = createDraftRevisionCounter(
      typeof options.resetVersion === "number" ? options.resetVersion : 0,
    );
    const snapshot = (): NativeFlashcardDraft => {
      const current = optionsRef.current;
      const values = current.form.getValues();
      const revision = nextRevision(
        documentSnapshot([
          values.id,
          values.type,
          values.front,
          values.back,
          values.folderId,
          values.newFolderPath ?? "",
        ]),
      );
      return {
        sessionId,
        revision,
        type: values.type,
        front: values.front,
        back: values.back,
        folderPath:
          current.folders?.find((folder) => folder.id === values.folderId)
            ?.path ?? pendingNewFolderPath(values),
      };
    };
    const findFolder = (path: string) =>
      findFolderByPath(optionsRef.current.folders ?? [], path);
    const setValue = (name: string, value: unknown) =>
      optionsRef.current.form.setValue(
        name as Path<TValues>,
        value as PathValue<TValues, Path<TValues>>,
        { shouldDirty: true, shouldTouch: true, shouldValidate: true },
      );
    return workspaceRef.current.register({
      sessionId,
      snapshot,
      lastPart: () => optionsRef.current.lastPart ?? 0,
      available: () => {
        const { blocked, foldersLoading } = optionsRef.current;
        return (
          !foldersLoading &&
          !(typeof blocked === "function" ? blocked() : blocked) &&
          optionsRef.current.form.getValues().id === recordId
        );
      },
      findFolderPath: (path) => findFolder(path)?.path,
      apply: (change: FlashcardDraftChange) => {
        if (change.field !== "folder") {
          setValue(change.field, change.content);
          return;
        }
        // A path missing from the list is created when the card is saved.
        const folder = findFolder(change.path);
        setValue("newFolderPath", folder ? undefined : change.path);
        setValue("folderId", folder?.id ?? "");
      },
    });
  }, [options.enabled, options.resetVersion, hasWorkspace, recordId]);

  const pending =
    workspace?.pending?.sessionId === sessionRef.current
      ? workspace.pending
      : null;
  return { pending, decide: workspace?.decide, blocked: Boolean(pending) };
}
