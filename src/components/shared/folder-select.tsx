"use client";

import { CheckIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useId, useRef, useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PickerChevron, pickerTriggerClass } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  folderPathMatchesQuery,
  formatFolderPath,
  typedFolderPath,
} from "@/features/folders/paths";
import type { FolderEntity, FolderOption } from "@/features/folders/types";
import { cn } from "@/lib/utils";

interface FolderSelectProps {
  value: string | null;
  onChange: (value: string | null) => void;
  folders: Array<FolderEntity | FolderOption>;
  placeholder?: string;
  id?: string;
  label?: string;
  error?: string;
  ariaInvalid?: boolean;
  disabled?: boolean;
  onCreateFolder?: (name: string) => Promise<boolean>;
  /** A path the owner creates on save, shown while no folder is selected. */
  newFolderPath?: string;
  /** While the list loads, a chosen folder shows a placeholder bar, not the empty prompt. */
  loading?: boolean;
}

interface FolderSelectDropdownProps {
  folders: Array<FolderEntity | FolderOption>;
  value: string | null;
  listboxId: string;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onSelect: (id: string) => void;
  onCreateFolder?: (name: string) => Promise<boolean>;
  isCreatingFolder: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

function getFolderLabel(folder: FolderEntity | FolderOption): string {
  return "path" in folder ? folder.path : folder.name;
}

function canCreateFolder(
  folders: Array<FolderEntity | FolderOption>,
  name: string,
): boolean {
  return (
    name.length > 0 &&
    !folders.some(
      (folder) => getFolderLabel(folder).toLowerCase() === name.toLowerCase(),
    )
  );
}

function FolderSelectDropdown({
  folders,
  value,
  listboxId,
  searchQuery,
  onSearchChange,
  onSelect,
  onCreateFolder,
  isCreatingFolder,
  inputRef,
}: Readonly<FolderSelectDropdownProps>) {
  const filtered = folders.filter((folder) =>
    folderPathMatchesQuery(getFolderLabel(folder), searchQuery),
  );
  // A typed path creates the folders along it, read the way it searches.
  const createName = typedFolderPath(searchQuery);
  const showCreate = onCreateFolder && canCreateFolder(folders, createName);

  function handleCreateSelect() {
    if (!onCreateFolder) {
      return;
    }

    void onCreateFolder(createName);
  }

  const firstFolder = onCreateFolder && !folders.length;
  return (
    <PopoverPortal>
      <PopoverContent
        align="start"
        className="w-(--radix-popover-trigger-width) p-0"
      >
        <Command shouldFilter={false}>
          <CommandInput
            ref={inputRef}
            value={searchQuery}
            onValueChange={onSearchChange}
            placeholder={
              firstFolder ? "Name your first folder" : "Search folders by path"
            }
          />
          <CommandList id={listboxId}>
            <CommandEmpty>
              {firstFolder
                ? "Type a name above, then choose Create."
                : "No folders found."}
            </CommandEmpty>
            {filtered.map((folder) => {
              const folderLabel = getFolderLabel(folder);
              const isSelected = folder.id === value;

              return (
                <CommandItem
                  key={folder.id}
                  value={folderLabel}
                  onSelect={() => onSelect(folder.id)}
                  className="gap-2"
                >
                  <CheckIcon
                    aria-hidden
                    weight="bold"
                    className={cn(
                      "size-4 shrink-0",
                      isSelected ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="truncate">
                    {formatFolderPath(folderLabel)}
                  </span>
                </CommandItem>
              );
            })}
            {showCreate ? (
              <CommandItem
                value={`Create ${createName}`}
                disabled={isCreatingFolder}
                onSelect={handleCreateSelect}
                className="gap-2 border-border border-t"
              >
                {isCreatingFolder ? (
                  <Spinner className="size-4" />
                ) : (
                  <PlusIcon
                    aria-hidden
                    weight="bold"
                    className="size-4 shrink-0"
                  />
                )}
                <span className="truncate">
                  Create {formatFolderPath(createName).trim()}
                </span>
              </CommandItem>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </PopoverPortal>
  );
}

export function FolderSelect({
  value,
  onChange,
  folders,
  placeholder = "Select a folder",
  id,
  label = "Folder",
  error,
  ariaInvalid,
  disabled,
  onCreateFolder,
  newFolderPath,
  loading = false,
}: Readonly<FolderSelectProps>) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();

  const selectedFolder = folders.find((folder) => folder.id === value) ?? null;
  const resolvingSelection = loading && value !== null && !selectedFolder;
  const triggerPath = selectedFolder
    ? getFolderLabel(selectedFolder)
    : newFolderPath;

  useEffect(() => {
    if (!open) {
      setSearchQuery("");
      return;
    }

    inputRef.current?.focus();
  }, [open]);

  function handleSelect(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    setSearchQuery("");
  }

  async function handleCreateFolder(name: string) {
    if (!onCreateFolder || isCreatingFolder) {
      return false;
    }

    setIsCreatingFolder(true);
    try {
      const created = await onCreateFolder(name);
      if (created) {
        setOpen(false);
        setSearchQuery("");
      }
      return created;
    } finally {
      setIsCreatingFolder(false);
    }
  }

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {/* Popover open is forced false when disabled to prevent state drift from keyboard/programmatic triggers */}
      <Popover open={disabled ? false : open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            aria-haspopup="listbox"
            aria-controls={listboxId}
            aria-expanded={open}
            data-invalid={ariaInvalid ? "true" : undefined}
            disabled={disabled}
            className={cn(
              pickerTriggerClass,
              "data-[placeholder=true]:text-muted-foreground data-invalid:ring-destructive/20 data-invalid:border-destructive h-9 w-full",
            )}
            data-placeholder={
              selectedFolder || newFolderPath ? undefined : "true"
            }
            aria-busy={resolvingSelection || undefined}
          >
            {resolvingSelection ? (
              <Skeleton className="h-4 w-40 max-w-full" />
            ) : null}
            <span
              className={cn(
                "min-w-0 flex-1 truncate text-left",
                resolvingSelection && "sr-only",
              )}
            >
              {triggerPath
                ? formatFolderPath(triggerPath)
                : !loading && onCreateFolder && !folders.length
                  ? "Create your first folder"
                  : placeholder}
            </span>
            {!selectedFolder && newFolderPath ? (
              <span className="shrink-0 text-xs text-muted-foreground">
                New folder
              </span>
            ) : null}
            <PickerChevron />
          </button>
        </PopoverTrigger>
        <FolderSelectDropdown
          folders={folders}
          value={value}
          listboxId={listboxId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSelect={handleSelect}
          onCreateFolder={onCreateFolder ? handleCreateFolder : undefined}
          isCreatingFolder={isCreatingFolder}
          inputRef={inputRef}
        />
      </Popover>
      {error ? <FieldError errors={[{ message: error }]} /> : null}
    </Field>
  );
}
