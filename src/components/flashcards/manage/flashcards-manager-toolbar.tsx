"use client";

import {
  Archive,
  Clock,
  CopyPlus,
  Flame,
  Layers,
  type LucideIcon,
  Repeat,
  Search,
} from "lucide-react";
import type { JSX, ReactNode } from "react";
import { ToolbarActionBar } from "@/components/flashcards/manage/flashcards-manager-toolbar-actions";
import type { BulkCardMarks } from "@/components/flashcards/manage/use-bulk-card-marks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  type FlashcardManageFilter,
  flashcardManageFilterSchema,
} from "@/features/flashcards/validation";

interface FlashcardsManagerToolbarProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  /** Folder scope control, shown beside the card filter. */
  folderFilter: ReactNode;
  selectedFlashcardIds: string[];
  filter?: FlashcardManageFilter;
  onFilterChange: (filter: FlashcardManageFilter | undefined) => void;
  isCopyingSelection: boolean;
  onCopySelection: () => void;
  onOpenCreateDialog: () => void;
  onOpenBulkMoveDialog: () => void;
  onOpenBulkDeleteDialog: () => void;
  onOpenBulkResetDialog: () => void;
  onClearSelection: () => void;
  bulkMarks: BulkCardMarks;
}

const inReviewValue = "inReview";

const manageFilterOptions: Array<{
  value: FlashcardManageFilter | typeof inReviewValue;
  label: string;
  icon: LucideIcon;
}> = [
  { value: inReviewValue, label: "In review", icon: Repeat },
  { value: "studyLater", label: "Study later", icon: Clock },
  { value: "struggling", label: "Struggling", icon: Flame },
  { value: "archived", label: "Archived", icon: Archive },
  { value: "all", label: "All cards", icon: Layers },
];

// One pick-one list choice; the default is what review will show.
function ManageFilterSelect({
  filter,
  onFilterChange,
}: Readonly<{
  filter?: FlashcardManageFilter;
  onFilterChange: (filter: FlashcardManageFilter | undefined) => void;
}>): JSX.Element {
  return (
    <Select
      value={filter ?? inReviewValue}
      onValueChange={(value) => {
        const parsed = flashcardManageFilterSchema.safeParse(value);
        onFilterChange(parsed.success ? parsed.data : undefined);
      }}
    >
      <SelectTrigger aria-label="Show cards" className="shrink-0">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {manageFilterOptions.map(({ value, label, icon: Icon }) => (
          <SelectItem key={value} value={value}>
            <Icon className="size-3.5" />
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function FlashcardsManagerToolbar({
  searchQuery,
  onSearchQueryChange,
  folderFilter,
  selectedFlashcardIds,
  filter,
  onFilterChange,
  isCopyingSelection,
  onCopySelection,
  onOpenCreateDialog,
  onOpenBulkMoveDialog,
  onOpenBulkDeleteDialog,
  onOpenBulkResetDialog,
  onClearSelection,
  bulkMarks,
}: Readonly<FlashcardsManagerToolbarProps>): JSX.Element {
  const selectedCount = selectedFlashcardIds.length;

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(event) => onSearchQueryChange(event.target.value)}
              placeholder="Search front, back, or folder path…"
              className="pl-9"
            />
          </div>
          <Button
            type="button"
            onClick={onOpenCreateDialog}
            className="max-sm:size-9 max-sm:has-[>svg]:px-0"
          >
            <CopyPlus className="size-4" />
            {/* Phones show only the icon; the text still names the button. */}
            <span className="max-sm:sr-only">Create flashcard</span>
          </Button>
        </div>
        {/* Selecting cards swaps the filters for the selection's actions. */}
        <div className="flex min-h-9 items-center gap-2">
          {selectedCount > 0 ? (
            <>
              <p className="whitespace-nowrap text-sm text-muted-foreground">
                {`${selectedCount} selected`}
              </p>
              <ToolbarActionBar
                isCopyingSelection={isCopyingSelection}
                onCopySelection={onCopySelection}
                onOpenBulkMoveDialog={onOpenBulkMoveDialog}
                onOpenBulkDeleteDialog={onOpenBulkDeleteDialog}
                onOpenBulkResetDialog={onOpenBulkResetDialog}
                onClearSelection={onClearSelection}
                bulkMarks={bulkMarks}
              />
            </>
          ) : (
            <>
              {folderFilter}
              <ManageFilterSelect
                filter={filter}
                onFilterChange={onFilterChange}
              />
            </>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
