"use client";

import {
  type ComponentProps,
  type DragEvent,
  type ReactNode,
  useState,
} from "react";
import {
  getDroppedFiles,
  hasDraggedFiles,
} from "@/components/files/file-drag-events";
import { cn } from "@/lib/utils";

interface FileDropButtonProps
  extends Omit<ComponentProps<"button">, "children"> {
  invalid: boolean;
  onDropFile: (file: File) => void;
  children: (isDragActive: boolean) => ReactNode;
}

/**
 * The dashed area that takes one dropped file and browses for one on click.
 *
 * @example <FileDropButton invalid={false} onClick={browse} onDropFile={select}>{() => "Drop a file, or browse"}</FileDropButton>
 */
export function FileDropButton({
  invalid,
  onDropFile,
  className,
  children,
  ...props
}: Readonly<FileDropButtonProps>) {
  const [isDragActive, setIsDragActive] = useState(false);

  function handleDragOver(event: DragEvent<HTMLButtonElement>) {
    if (props.disabled || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    setIsDragActive(true);
  }

  function handleDragLeave(event: DragEvent<HTMLButtonElement>) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null))
      setIsDragActive(false);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>) {
    event.preventDefault();
    setIsDragActive(false);
    const [file] = getDroppedFiles(event.dataTransfer);
    if (file && !props.disabled) onDropFile(file);
  }

  return (
    <button
      type="button"
      {...props}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "flex w-full flex-col items-center justify-center gap-1 rounded-md border-2 border-dashed px-4 py-5 text-center text-sm text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
        isDragActive
          ? "border-primary bg-primary/10"
          : invalid
            ? "border-destructive bg-destructive/5"
            : "border-muted-foreground/70 bg-muted/20 hover:border-primary hover:bg-muted/50",
        className,
      )}
    >
      {children(isDragActive)}
    </button>
  );
}
