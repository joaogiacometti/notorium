"use client";

import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { SearchCommandGroups } from "@/components/navbar/search-command-groups";
import {
  type ContextFreeDialog,
  filterSearchCommands,
} from "@/components/navbar/search-commands";
import type { ActiveCreateDialog } from "@/components/navbar/search-create-dialogs";
import {
  DocumentResultGroup,
  FlashcardResultGroup,
  loadSearchMath,
  NoteResultGroup,
} from "@/components/navbar/search-result-groups";
import { useSearchCommandActions } from "@/components/navbar/use-search-command-actions";
import { useSearchResults } from "@/components/navbar/use-search-results";
import { GlobalSearchProvider } from "@/components/shared/global-search-context";
import { useShortcutsDialogOpen } from "@/components/shortcuts/shortcuts-suspension-context";
import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandList,
} from "@/components/ui/command";
import { Skeleton } from "@/components/ui/skeleton";
import { folderOptionsQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { getFolderIdFromPathname } from "@/lib/navigation/folder-path";
import { useFlashcardListContext } from "@/lib/navigation/use-flashcard-list-context";
import { useGuardedRouter } from "@/lib/navigation/use-leave-guard";

function loadSearchCreateDialogs() {
  return import("@/components/navbar/search-create-dialogs");
}

// The create forms validate rich text with the editor schema, so they stay out
// of every page's bundle. Opening search preloads them and snippet math, since
// a create command is one keystroke away and results follow the first query.
const SearchCreateDialogs = dynamic(
  () => loadSearchCreateDialogs().then((module) => module.SearchCreateDialogs),
  { ssr: false },
);

interface GlobalSearchProps {
  userId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The shell content that can open search and create dialogs from here. */
  children?: React.ReactNode;
}

/**
 * One dialog for both finding notes, files, quizzes, concept maps, and flashcards and running
 * commands (create, go to, settings). Opened with Cmd/Ctrl+K or from the sidebar.
 */
export function GlobalSearch({
  userId,
  open,
  onOpenChange,
  children,
}: Readonly<GlobalSearchProps>) {
  const shortcutsSuspended = useShortcutsDialogOpen();
  const router = useGuardedRouter();
  const pathname = usePathname();
  const listContext = useFlashcardListContext();
  const [, startNavTransition] = useTransition();
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [activeDialog, setActiveDialog] = useState<ActiveCreateDialog | null>(
    null,
  );
  const [createFolderId, setCreateFolderId] = useState<string | null>(null);
  // Mounted from the first create on, so closing still plays the exit animation.
  const [createDialogsMounted, setCreateDialogsMounted] = useState(false);

  const { data: folders = [] } = useQuery({
    ...folderOptionsQuery(),
    enabled: (open || activeDialog !== null) && userId.length > 0,
  });
  const results = useSearchResults(query, userId, open);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "k" || !(e.metaKey || e.ctrlKey)) {
        return;
      }
      if (shortcutsSuspended || activeDialog !== null) {
        return;
      }
      e.preventDefault();
      onOpenChange(!open);
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [shortcutsSuspended, activeDialog, open, onOpenChange]);

  useEffect(() => {
    if (!open) return;
    void loadSearchCreateDialogs();
    void loadSearchMath();
  }, [open]);

  // cmdk keeps the search text in the shared Command context, so clear it on
  // close; otherwise the next open starts pre-filtered by the old query.
  function handleOpenChange(nextOpen: boolean) {
    onOpenChange(nextOpen);
    if (!nextOpen) {
      setQuery("");
    }
  }

  function navigate(href: string) {
    handleOpenChange(false);
    startNavTransition(() => router.push(href));
  }

  function openCreate(dialog: ContextFreeDialog, targetFolderId?: string) {
    setCreateFolderId(
      targetFolderId ?? getFolderIdFromPathname(pathname) ?? null,
    );
    setCreateDialogsMounted(true);
    setActiveDialog(dialog);
  }

  const runAction = useSearchCommandActions({
    onClose: () => handleOpenChange(false),
    onNavigate: navigate,
    onCreate: openCreate,
  });

  const commands = filterSearchCommands(query);
  const hasResults =
    results.notes.length +
      results.files.length +
      results.quizzes.length +
      results.conceptMaps.length +
      results.flashcards.length >
    0;

  return (
    <GlobalSearchProvider
      value={{ openSearch: () => onOpenChange(true), openCreate }}
    >
      {children}
      <CommandDialog
        open={open}
        onOpenChange={handleOpenChange}
        title="Search and commands"
        description="Search your notes, files, quizzes, concept maps, and flashcards or run a command"
        commandProps={{ shouldFilter: false }}
      >
        <CommandInput
          ref={searchInput}
          value={query}
          onValueChange={setQuery}
          maxLength={LIMITS.searchQueryMax}
          placeholder="Search notes, files, quizzes, concept maps, and flashcards, or run a command…"
        />
        <CommandList>
          {!results.isSearching &&
            !results.hasError &&
            commands.length === 0 &&
            !hasResults && (
              <CommandEmpty>
                <p>
                  No matching commands, notes, files, quizzes, concept maps, or
                  flashcards.
                </p>
                <Button
                  size="sm"
                  variant="link"
                  onClick={() => {
                    setQuery("");
                    searchInput.current?.focus();
                  }}
                >
                  Clear search
                </Button>
              </CommandEmpty>
            )}
          <SearchCommandGroups commands={commands} onRun={runAction} />
          {results.isSearching && !hasResults ? <SearchingRow /> : null}
          {results.hasError ? <SearchErrorRow onRetry={results.retry} /> : null}
          <NoteResultGroup
            notes={results.notes}
            highlightQuery={results.highlightQuery}
            onSelect={navigate}
          />
          <DocumentResultGroup
            heading="Files"
            documents={results.files.map((file) => ({
              ...file,
              icon: { kind: "file", type: file.type },
            }))}
            highlightQuery={results.highlightQuery}
            onSelect={navigate}
          />
          <DocumentResultGroup
            heading="Quizzes"
            documents={results.quizzes.map((quiz) => ({
              ...quiz,
              icon: { kind: "quiz" },
            }))}
            highlightQuery={results.highlightQuery}
            onSelect={navigate}
          />
          <DocumentResultGroup
            heading="Concept maps"
            documents={results.conceptMaps.map((map) => ({
              ...map,
              icon: { kind: "map" },
            }))}
            highlightQuery={results.highlightQuery}
            onSelect={navigate}
          />
          <FlashcardResultGroup
            flashcards={results.flashcards}
            highlightQuery={results.highlightQuery}
            listContext={listContext}
            onSelect={navigate}
          />
        </CommandList>
      </CommandDialog>
      {createDialogsMounted ? (
        <SearchCreateDialogs
          activeDialog={activeDialog}
          folderId={createFolderId}
          folders={folders}
          onClose={() => {
            setActiveDialog(null);
            setCreateFolderId(null);
          }}
          onNavigate={navigate}
        />
      ) : null}
    </GlobalSearchProvider>
  );
}

/** Shown instead of results when the server search failed. */
function SearchErrorRow({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div
      role="alert"
      className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"
    >
      Couldn't search your library.
      <Button
        type="button"
        variant="link"
        size="sm"
        className="h-auto p-0"
        onClick={onRetry}
      >
        Retry
      </Button>
    </div>
  );
}

/** Shown below the commands while a typed query's first matches load. */
function SearchingRow() {
  return (
    <div role="status" className="space-y-1.5 px-3 py-3">
      <span className="sr-only">Searching</span>
      <div className="flex items-center gap-2.5 py-1.5">
        <Skeleton className="size-4.5 shrink-0 rounded-sm" />
        <Skeleton className="h-4 w-44" />
      </div>
      <div className="flex items-center gap-2.5 py-1.5">
        <Skeleton className="size-4.5 shrink-0 rounded-sm" />
        <Skeleton className="h-4 w-32" />
      </div>
      <div className="flex items-center gap-2.5 py-1.5">
        <Skeleton className="size-4.5 shrink-0 rounded-sm" />
        <Skeleton className="h-4 w-36" />
      </div>
    </div>
  );
}
