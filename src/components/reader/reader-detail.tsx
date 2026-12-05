"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Download, MoreVertical, Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, useTransition } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { AssistantSurfaceHost } from "@/components/assistant/assistant-surface-host";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { DeleteDocumentDialog } from "@/components/documents/delete-document-dialog";
import {
  DOCUMENT_KIND_ACTIONS,
  runDocumentAction,
} from "@/components/documents/document-kind-actions";
import { RenameDocumentDialog } from "@/components/documents/rename-document-dialog";
import { ZenModeToggle } from "@/components/documents/zen-mode-toggle";
import type { ReaderChrome } from "@/components/reader/reader-chrome";
import { useElementSize } from "@/components/reader/use-element-size";
import { useMediaQuery } from "@/components/reader/use-media-query";
import { AppPageContainer } from "@/components/shared/app-page-container";
import { PageTopBar } from "@/components/shared/page-top-bar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getAttachmentReadUrl } from "@/features/attachments/pathname";
import type { FileEntity } from "@/features/files/types";
import { useZenMode } from "@/lib/editor/use-zen-mode";
import { cn } from "@/lib/utils";

type ReaderDetailRecord = Pick<
  FileEntity,
  "id" | "title" | "folderId" | "fileName" | "blobPathname"
>;

/** What the page hands its reader. */
export interface ReaderSurfaceProps {
  fileUrl: string;
  chrome: ReaderChrome;
}

// A bar over the text: translucent, so the page reads as continuing under it,
// and sliding off its edge rather than collapsing.
const FLOATING_BAR =
  "absolute inset-x-0 z-raised border-border/60 bg-background/85 backdrop-blur-md transition-transform duration-200 ease-out motion-reduce:transition-none";

// Tailwind's `sm` breakpoint: below it the reader is laid out for phones.
const PHONE_QUERY = "(max-width: 39.99rem)";

interface ReaderDetailProps {
  file: ReaderDetailRecord;
  folderName: string;
  renderReader: (surface: ReaderSurfaceProps) => ReactNode;
}

/**
 * A file's page around its format's reader: title, zen mode, and the file
 * actions (rename, download, delete).
 *
 * @example
 * <ReaderDetail file={file} folderName={name} renderReader={(surface) => <LazyPdfReader {...surface} … />} />
 */
export function ReaderDetail({
  file,
  folderName,
  renderReader,
}: Readonly<ReaderDetailProps>) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [, startNavTransition] = useTransition();
  const { isZenMode, toggleZenMode } = useZenMode();
  const assistantWorkspace = useAssistantWorkspace();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const phone = useMediaQuery(PHONE_QUERY);
  // On phones and in zen mode the title and reading bar float over the text
  // and leave while reading down. They slide rather than collapse, so the
  // text never resizes or reflows under the reader's eyes.
  const floating = phone || isZenMode;
  const [chromeHidden, setChromeHidden] = useState(false);
  // Bars that start or stop floating (a phone turned, say) come back shown.
  const [floatedAs, setFloatedAs] = useState(floating);
  if (floatedAs !== floating) {
    setFloatedAs(floating);
    setChromeHidden(false);
  }
  const hidden = floating && chromeHidden;
  const [top, setTop] = useState<HTMLElement | null>(null);
  const [bottom, setBottom] = useState<HTMLElement | null>(null);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLElement | null>(null);
  // Measured as laid out, so sliding a bar away doesn't change its room.
  const topHeight = useElementSize(top, "border").height;
  const bottomHeight = useElementSize(bottom, "border").height;
  const fileUrl = getAttachmentReadUrl(file.blobPathname);

  const actionSize = floating ? "size-9" : "size-10";

  const chrome: ReaderChrome = {
    floating,
    hidden,
    insets: floating
      ? { top: topHeight, bottom: bottomHeight }
      : { top: 0, bottom: 0 },
    onHiddenChange(next) {
      // Controls in use stay rather than slide away from under the reader.
      if (next && [top, bottom].some((bar) => bar && isInUse(bar))) return;
      setChromeHidden(next);
    },
    toolbarSlot,
  };

  return (
    <>
      {!isZenMode ? (
        <PageTopBar
          breadcrumb={{
            parent: { label: folderName, icon: "folder" },
            current: { label: file.title },
          }}
        />
      ) : null}
      <AppPageContainer
        maxWidth="7xl"
        className={cn(
          "flex flex-col overflow-hidden px-0",
          isZenMode && assistantWorkspace?.open && "lg:pr-96",
          isZenMode
            ? "fixed inset-0 z-immersive h-dvh max-w-none bg-background"
            : "h-[calc(100dvh-3.5rem)]",
          floating ? "py-0" : "pt-2 pb-0 sm:pt-6 sm:pb-4 lg:pb-6",
        )}
      >
        {/* Zen mode covers the app shell, so the assistant portals in here. */}
        {isZenMode ? <AssistantSurfaceHost /> : null}
        {/* The floating bars span this box, which stops short of the
            assistant's room in zen mode rather than running under it. */}
        <div className="relative flex min-h-0 flex-1 flex-col gap-2 sm:gap-4">
          <div
            ref={setTop}
            inert={hidden}
            className={
              floating
                ? cn(
                    FLOATING_BAR,
                    "top-0 border-b",
                    hidden && "-translate-y-full",
                  )
                : "flex shrink-0 flex-col gap-2 sm:gap-4"
            }
          >
            <div
              className={cn(
                "min-w-0 items-center gap-2",
                floating
                  ? "grid h-12 grid-cols-[1fr_minmax(0,auto)_1fr] px-2 sm:px-3"
                  : "flex justify-between px-4 sm:gap-4 sm:px-0",
              )}
            >
              {floating ? <span aria-hidden="true" /> : null}
              <h1
                title={file.title}
                className={cn(
                  "min-w-0 truncate tracking-tight",
                  floating
                    ? "text-center text-sm font-medium"
                    : "text-xl leading-10 font-semibold sm:px-3",
                )}
              >
                {file.title}
              </h1>
              <div className="flex shrink-0 justify-end gap-1 sm:gap-2">
                {isZenMode ? (
                  <AssistantLauncherButton className={actionSize} />
                ) : null}
                <ZenModeToggle
                  isZenMode={isZenMode}
                  onToggle={() => {
                    setChromeHidden(false);
                    toggleZenMode();
                  }}
                  className={actionSize}
                />
                <FileActionsMenu
                  className={actionSize}
                  downloadUrl={fileUrl}
                  fileName={file.fileName}
                  onRename={() => setRenameOpen(true)}
                  onDelete={() => setDeleteOpen(true)}
                />
              </div>
            </div>
            {floating ? null : (
              <div ref={setToolbarSlot} className="contents" />
            )}
          </div>
          {renderReader({ fileUrl, chrome })}
          {floating ? (
            <div
              ref={setBottom}
              inert={hidden}
              className={cn(
                FLOATING_BAR,
                "bottom-0 border-t px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] sm:px-3",
                hidden && "translate-y-full",
              )}
            >
              <div ref={setToolbarSlot} className="contents" />
            </div>
          ) : null}
          {/* With the bars away, a mouse at either edge brings them back. */}
          {hidden ? (
            <>
              <EdgeReveal edge="top" onReveal={() => setChromeHidden(false)} />
              <EdgeReveal
                edge="bottom"
                onReveal={() => setChromeHidden(false)}
              />
            </>
          ) : null}
        </div>
      </AppPageContainer>

      <RenameDocumentDialog
        kindLabel={DOCUMENT_KIND_ACTIONS.file.label}
        title={file.title}
        titleSchema={DOCUMENT_KIND_ACTIONS.file.titleSchema}
        open={renameOpen}
        onOpenChange={setRenameOpen}
        onRename={(title) =>
          runDocumentAction(
            queryClient,
            () => DOCUMENT_KIND_ACTIONS.file.rename(file.id, title),
            file.folderId,
          )
        }
        onSuccess={() => setRenameOpen(false)}
      />
      <DeleteDocumentDialog
        kindLabel={DOCUMENT_KIND_ACTIONS.file.label}
        title={file.title}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDelete={() =>
          runDocumentAction(
            queryClient,
            () => DOCUMENT_KIND_ACTIONS.file.remove(file.id),
            file.folderId,
          )
        }
        onSuccess={() => {
          setDeleteOpen(false);
          startNavTransition(() => router.push("/"));
        }}
      />
    </>
  );
}

interface FileActionsMenuProps {
  className?: string;
  downloadUrl: string;
  fileName: string;
  onRename: () => void;
  onDelete: () => void;
}

function FileActionsMenu({
  className,
  downloadUrl,
  fileName,
  onRename,
  onDelete,
}: Readonly<FileActionsMenuProps>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-lg"
          className={cn("shrink-0", className)}
          aria-label="Open file actions"
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onRename}>
          <Pencil className="size-4" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <a href={downloadUrl} download={fileName}>
            <Download className="size-4" />
            Download
          </a>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={onDelete}>
          <Trash2 className="size-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Keyboard focus or a mouse on a bar. A button clicked with the mouse keeps
// focus without being in use, and touch screens leave `:hover` on whatever
// was tapped last, so neither holds the bars.
function isInUse(bar: HTMLElement): boolean {
  return (
    bar.querySelector(":focus-visible") !== null ||
    (bar.matches(":hover") && window.matchMedia("(hover: hover)").matches)
  );
}

// A strip along the page's edge, thin enough not to get in the way of text.
function EdgeReveal({
  edge,
  onReveal,
}: Readonly<{ edge: "top" | "bottom"; onReveal: () => void }>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-x-0 z-raised h-3",
        edge === "top" ? "top-0" : "bottom-0",
      )}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") onReveal();
      }}
    />
  );
}
