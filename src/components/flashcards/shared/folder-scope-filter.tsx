"use client";

import { Check, ChevronsUpDown, Folder, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { formatFolderPath } from "@/features/folders/paths";
import type { FolderOption } from "@/features/folders/types";
import { getFlashcardsHref } from "@/lib/navigation/detail-page-back-link";
import { useSmoothedLoadingState } from "@/lib/react/use-smoothed-loading-state";
import { cn } from "@/lib/utils";

interface FolderScopeFilterProps {
  folders: FolderOption[];
  selectedFolderId?: string;
  className?: string;
  onPendingChange?: (pending: boolean) => void;
}

const allFoldersValue = "__all_folders__";

/**
 * Folder filter for the flashcard list: picking a folder scopes the list to
 * that folder (and descendants) by setting `?folderId`; "All folders" clears it.
 *
 * @example
 * <FolderScopeFilter folders={folders} selectedFolderId="s-1" />
 */
export function FolderScopeFilter({
  folders,
  selectedFolderId,
  className,
  onPendingChange,
}: Readonly<FolderScopeFilterProps>) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [pendingFolderId, setPendingFolderId] = useState<string | null>(null);
  const isPending = pendingFolderId !== null;
  const isPendingVisible = useSmoothedLoadingState(isPending, {
    delayMs: 0,
    minimumVisibleMs: 180,
  });
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const selectedFolder = folders.find(
    (folder) => folder.id === selectedFolderId,
  );
  const selectedLabel = selectedFolder
    ? formatFolderPath(selectedFolder.path)
    : "All folders";
  const filteredFolders = getFilteredFolders(folders, searchQuery);

  useEffect(() => {
    if (pendingFolderId === null) {
      return;
    }

    const requestedId =
      pendingFolderId === allFoldersValue ? undefined : pendingFolderId;

    if (selectedFolderId === requestedId) {
      setPendingFolderId(null);
    }
  }, [selectedFolderId, pendingFolderId]);

  useEffect(() => {
    onPendingChange?.(isPendingVisible);
  }, [isPendingVisible, onPendingChange]);

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      return;
    }

    inputRef.current?.focus();
  }, [open]);

  function handleSelect(value: string) {
    const nextFolderId = value === allFoldersValue ? undefined : value;
    setOpen(false);
    setSearchQuery("");

    if (nextFolderId === selectedFolderId) {
      return;
    }

    setPendingFolderId(value);

    startTransition(() => {
      router.replace(getFlashcardsHref(nextFolderId));
    });
  }

  return (
    <div
      className={cn("flex items-center gap-2", className)}
      data-testid="folder-scope-filter"
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-label="Filter by folder"
            disabled={isPending}
            className="inline-flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 text-sm outline-none transition-[color,box-shadow] hover:bg-accent/50 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 dark:bg-input/30 dark:hover:bg-input/50"
          >
            <Folder className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate text-left">
              {selectedLabel}
            </span>
            {isPendingVisible ? (
              <Loader2 className="size-3.5 shrink-0 animate-spin text-muted-foreground" />
            ) : (
              <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground opacity-60" />
            )}
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          className="w-64 max-w-[calc(100vw-2rem)] p-0"
        >
          <Command shouldFilter={false}>
            <CommandInput
              ref={inputRef}
              value={searchQuery}
              onValueChange={setSearchQuery}
              placeholder="Search folder paths"
            />
            <CommandList>
              <CommandEmpty>No folders found.</CommandEmpty>
              <ScopeCommandItem
                value={allFoldersValue}
                label="All folders"
                selected={!selectedFolderId}
                onSelect={handleSelect}
              />
              {filteredFolders.map((folder) => (
                <ScopeCommandItem
                  key={folder.id}
                  value={folder.id}
                  label={formatFolderPath(folder.path)}
                  selected={folder.id === selectedFolderId}
                  onSelect={handleSelect}
                />
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

function ScopeCommandItem({
  value,
  label,
  selected,
  onSelect,
}: Readonly<{
  value: string;
  label: string;
  selected: boolean;
  onSelect: (value: string) => void;
}>) {
  return (
    <CommandItem
      value={label}
      onSelect={() => onSelect(value)}
      className="gap-2"
    >
      <Check
        className={cn(
          "size-4 shrink-0",
          selected ? "opacity-100" : "opacity-0",
        )}
      />
      <span className="truncate">{label}</span>
    </CommandItem>
  );
}

function getFilteredFolders(folders: FolderOption[], query: string) {
  const normalizedQuery = query.trim().toLowerCase();

  if (normalizedQuery.length === 0) {
    return folders;
  }

  return folders.filter(
    (folder) =>
      folder.path.toLowerCase().includes(normalizedQuery) ||
      formatFolderPath(folder.path).toLowerCase().includes(normalizedQuery),
  );
}
