import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { Editor } from "@tiptap/react";
import { toast } from "sonner";
import { uploadAttachmentImage } from "@/lib/attachments/upload-attachment-image";
import { LIMITS } from "@/lib/config/limits";
import {
  getPastedImageFile,
  getPastedImageFileName,
} from "@/lib/editor/clipboard-image";
import { resolveEmbeddableImageUrl } from "@/lib/editor/tiptap-image-url";
import {
  getActionErrorMessage,
  resolveActionErrorMessage,
} from "@/lib/server/server-action-errors";

export type EditorImageUploadContext = "notes" | "flashcards";

export interface EditorImageUploadTracker {
  start: () => void;
  finish: () => void;
}

function insertImage(editor: Editor, src: string) {
  editor.chain().focus().setImage({ src }).run();
}

function consumePasteEvent(event: ClipboardEvent) {
  event.preventDefault();
  event.stopPropagation();
}

export function handleEditorPaste({
  editor,
  event,
  imageUploadContext,
  isImageUploadPending,
  tracker,
}: {
  editor: Editor;
  event: ClipboardEvent;
  imageUploadContext: EditorImageUploadContext;
  isImageUploadPending: () => boolean;
  tracker?: EditorImageUploadTracker;
}) {
  const imageFile = getPastedImageFile(event);
  if (imageFile) {
    consumePasteEvent(event);
    if (isImageUploadPending()) {
      return true;
    }

    void uploadPastedImage(editor, imageFile, imageUploadContext, tracker);
    return true;
  }

  const src = event.clipboardData?.getData("text/plain")?.trim() ?? "";
  const directImageUrl = resolveEmbeddableImageUrl(src);
  if (directImageUrl) {
    consumePasteEvent(event);
    insertImage(editor, directImageUrl);
    return true;
  }

  return false;
}

/**
 * Upload one image and return its address, or null after telling the user why
 * it failed.
 *
 * @example const src = await uploadImageFile(file, "flashcards");
 */
export async function uploadImageFile(
  file: File,
  context: EditorImageUploadContext,
): Promise<string | null> {
  if (file.size > LIMITS.attachmentMaxBytes) {
    toast.error(
      getActionErrorMessage("limits.attachmentSizeLimit", {
        max: LIMITS.attachmentMaxBytes,
      }),
    );
    return null;
  }
  const namedFile = new File([file], getPastedImageFileName(file), {
    type: file.type,
  });
  const result = await uploadAttachmentImage(namedFile, context);
  if (result.success) return result.url;
  toast.error(resolveActionErrorMessage(result));
  return null;
}

export async function uploadPastedImage(
  editor: Editor,
  file: File,
  context: EditorImageUploadContext,
  tracker?: EditorImageUploadTracker,
) {
  tracker?.start();
  try {
    const src = await uploadImageFile(file, context);
    if (src) insertImage(editor, src);
  } finally {
    tracker?.finish();
  }
}

export function createImageUrlPasteExtension(
  imageUploadContext: EditorImageUploadContext,
  isImageUploadPending: () => boolean,
  tracker?: EditorImageUploadTracker,
) {
  return Extension.create({
    name: "imageUrlPaste",
    addProseMirrorPlugins() {
      return [
        new Plugin({
          props: {
            handlePaste: (_, event) => {
              return handleEditorPaste({
                editor: this.editor,
                event,
                imageUploadContext,
                isImageUploadPending,
                tracker,
              });
            },
          },
        }),
      ];
    },
  });
}
