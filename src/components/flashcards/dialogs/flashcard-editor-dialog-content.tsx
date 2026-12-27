"use client";

import { type ReactNode, useRef } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { AssistantSurfaceHost } from "@/components/assistant/assistant-surface-host";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import {
  DialogClose,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { closestFromTarget } from "@/lib/shortcuts/event-target";
import { cn } from "@/lib/utils";

interface FlashcardEditorDialogContentProps {
  title: string;
  /** Room for a picture to draw on. */
  wide?: boolean;
  children: ReactNode;
}

const panelClassName =
  "flex w-full flex-col rounded-lg border bg-background shadow-lg";

/** Keep editor and global chat in one modal focus scope without changing layers.
 * @example <FlashcardEditorDialogContent title="Create flashcard">{form}</FlashcardEditorDialogContent>
 */
export function FlashcardEditorDialogContent({
  title,
  wide = false,
  children,
}: Readonly<FlashcardEditorDialogContentProps>) {
  const workspace = useAssistantWorkspace();
  const chatOpener = useRef<HTMLElement | null>(null);
  const maxHeight = wide ? "max-h-[calc(100svh-2rem)]" : "max-h-[90svh]";
  const panel = (
    <>
      <FlashcardEditorDialogHeader title={title} />
      {children}
    </>
  );
  if (!workspace)
    return (
      <DialogContent
        showCloseButton={false}
        onOpenAutoFocus={focusDialogContainer}
        onEscapeKeyDown={keepInnerEscape}
        className={cn(
          panelClassName,
          maxHeight,
          "gap-0 p-0",
          wide ? "sm:max-w-5xl" : "sm:max-w-2xl",
        )}
      >
        {panel}
      </DialogContent>
    );
  return (
    <DialogContent
      showCloseButton={false}
      onOpenAutoFocus={focusDialogContainer}
      onCloseAutoFocus={(event) => {
        if (!chatOpener.current?.isConnected) return;
        event.preventDefault();
        chatOpener.current.focus();
      }}
      onEscapeKeyDown={(event) => {
        keepInnerEscape(event);
        if (
          event.target instanceof Element &&
          event.target.closest("[data-study-assistant]")
        ) {
          event.preventDefault();
          if (event.repeat) return;
          // Radix sees Escape in capture, before the composer's menu can dismiss it.
          if (event.target.closest("[aria-activedescendant]")) return;
          workspace.setOpen(false);
          workspace.inlineLauncher?.focus();
        }
      }}
      // The chat lives in this layer while the editor is open, so it must not
      // fade or zoom out on close before returning to the sidebar.
      className={cn(
        "pointer-events-none inset-0 flex h-svh w-screen max-w-none translate-x-0 translate-y-0 items-center justify-center rounded-none border-0 bg-transparent p-4 shadow-none motion-safe:data-[state=open]:animate-none motion-safe:data-[state=closed]:animate-none sm:max-w-none",
        workspace.open && "lg:pr-[25rem]",
      )}
    >
      <DialogClose
        className="absolute inset-0 cursor-default"
        tabIndex={-1}
        aria-hidden="true"
      />
      <div
        className={cn(
          panelClassName,
          maxHeight,
          "pointer-events-auto relative",
          wide ? "max-w-5xl" : "max-w-2xl",
        )}
      >
        {panel}
      </div>
      <AssistantSurfaceHost
        onAttach={(focused) => {
          // Opened from a chat control (like a proposed card's Edit): the
          // chat moved in with it focused, so Radix would neither focus the
          // dialog nor know where to return focus on close.
          chatOpener.current = focused;
          focused?.closest<HTMLElement>('[role="dialog"]')?.focus();
        }}
      />
    </DialogContent>
  );
}

function FlashcardEditorDialogHeader({ title }: Readonly<{ title: string }>) {
  return (
    <div className="flex shrink-0 items-center gap-1 px-4 pt-4 pb-3 sm:px-6">
      <DialogTitle className="flex-1">{title}</DialogTitle>
      <AssistantLauncherButton />
      <DialogCloseButton label="Close flashcard editor" />
    </div>
  );
}

/** Radix sees Escape in capture, before an editor inside can drop its selection. */
function keepInnerEscape(event: KeyboardEvent) {
  if (closestFromTarget(event.target, "[data-handles-escape]"))
    event.preventDefault();
}

/** Radix focuses the first tabbable non-link on open. With the folder picker
 * disabled while folders load, that was the Front toolbar's Heading 1 button
 * (ring plus tooltip), and only sometimes. Focus the dialog itself so opening is
 * calm and Tab still starts at the first field. */
function focusDialogContainer(event: Event) {
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement) {
    event.currentTarget.focus();
  }
}
