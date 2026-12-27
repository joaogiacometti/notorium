"use client";

import { useEffect, useEffectEvent } from "react";
import { FileDropButton } from "@/components/files/file-drop-button";
import { NotoMark } from "@/components/shared/noto";
import { Spinner } from "@/components/ui/spinner";
import { getPastedImageFile } from "@/lib/editor/clipboard-image";
import { isEditableTarget } from "@/lib/shortcuts/event-target";

interface OcclusionDropzoneProps {
  pending: boolean;
  invalid: boolean;
  onBrowse: () => void;
  onSelectFile: (file: File) => void;
}

/**
 * Where an image occlusion card starts: drop, paste, or browse for a picture.
 *
 * @example <OcclusionDropzone pending={false} invalid={false} onBrowse={browse} onSelectFile={upload} />
 */
export function OcclusionDropzone({
  pending,
  invalid,
  onBrowse,
  onSelectFile,
}: Readonly<OcclusionDropzoneProps>) {
  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    // A text field keeps its own paste.
    if (event.defaultPrevented || isEditableTarget(event.target)) return;
    const file = getPastedImageFile(event);
    if (!file) return;
    event.preventDefault();
    onSelectFile(file);
  });
  useEffect(() => {
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, []);

  return (
    <FileDropButton
      invalid={invalid}
      aria-disabled={pending}
      aria-busy={pending || undefined}
      onClick={() => {
        if (!pending) onBrowse();
      }}
      onDropFile={onSelectFile}
      className="py-6"
    >
      {() => (
        <>
          {pending ? (
            <span className="flex size-14 items-center justify-center">
              <Spinner className="size-6" />
              <span className="sr-only">Uploading picture</span>
            </span>
          ) : (
            <NotoMark className="size-14" />
          )}
          <span className="font-medium">
            Drop or paste a picture, or browse
          </span>
          <span className="text-xs text-muted-foreground">
            Then drag over what you want to recall.
          </span>
        </>
      )}
    </FileDropButton>
  );
}
