"use client";

import { CheckIcon, FolderIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState } from "react";
import {
  ClearFilterButton,
  clearableTriggerClass,
} from "@/components/shared/clear-filter-button";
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
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PickerChevron, pickerTriggerClass } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  folderPathMatchesQuery,
  formatFolderPath,
} from "@/features/folders/paths";
import type { FolderOption } from "@/features/folders/types";
import { useSmoothedLoadingState } from "@/lib/react/use-smoothed-loading-state";
import { cn } from "@/lib/utils";

interface FolderScopeFilterProps {
  folders: FolderOption[];
  selectedFolderId?: string;
  className?: string;
  isPending: boolean;
  onChange: (folderId?: string) => void;
}

const allFoldersValue = "__all_folders__";

/**
 * Folder filter for the flashcard list: picking a folder scopes the list to
 * that folder (and descendants) by setting `?folderId`; "All folders" clears it.
 */
export function FolderScopeFilter({
  folders,
  selectedFolderId,
  className,
  isPending,
  onChange,
}: Readonly<FolderScopeFilterProps>) {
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
  // The chip is narrow: show the folder picked, with its full path on hover.
  const selectedLabel = selectedFolder?.name ?? "All folders";
  const selectedPath = selectedFolder
    ? formatFolderPath(selectedFolder.path)
    : undefined;
  const filteredFolders = folders.filter((folder) =>
    folderPathMatchesQuery(folder.path, searchQuery),
  );
  const showClear = Boolean(selectedFolder) && !isPendingVisible;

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

    onChange(nextFolderId);
  }

  return (
    <div
      className={cn("relative flex items-center gap-2", className)}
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
            className={cn(
              pickerTriggerClass,
              "h-9 w-full",
              showClear && clearableTriggerClass,
            )}
          >
            <FolderIcon
              aria-hidden
              className="size-4.5 shrink-0 text-muted-foreground"
            />
            <span
              className="min-w-0 flex-1 truncate text-left"
              title={selectedPath}
            >
              {selectedLabel}
            </span>
            {isPendingVisible ? (
              <Spinner className="size-4 text-muted-foreground" />
            ) : (
              <PickerChevron />
            )}
          </button>
        </PopoverTrigger>
        {showClear ? (
          <ClearFilterButton
            label="Show all folders"
            onClear={() => handleSelect(allFoldersValue)}
          />
        ) : null}
        <PopoverPortal>
          <PopoverContent align="start" className="w-64 p-0">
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
        </PopoverPortal>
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
      <CheckIcon
        aria-hidden
        weight="bold"
        className={cn(
          "size-4 shrink-0",
          selected ? "opacity-100" : "opacity-0",
        )}
      />
      <span className="truncate">{label}</span>
    </CommandItem>
  );
}
