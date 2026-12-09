"use client";

import {
  Archive,
  Clock,
  CopyPlus,
  Flame,
  Layers,
  Loader2,
  type LucideIcon,
  Repeat,
  Sparkles,
} from "lucide-react";
import type { JSX, ReactNode } from "react";
import {
  ToolbarActionBar,
  ToolbarClearButton,
} from "@/components/flashcards/manage/flashcards-manager-toolbar-actions";
import type { BulkCardMarks } from "@/components/flashcards/manage/use-bulk-card-marks";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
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
  /** Triage of the current page: analyze it, then leave the suggestions. */
  triage: {
    analyzing: boolean;
    onAnalyze: () => void;
    /** Suggestions on this page; while any show, they replace the filters. */
    suggestionCount: number;
    /** Drop the suggestions, back to the plain list. */
    onClear: () => void;
  };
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
  triage,
}: Readonly<FlashcardsManagerToolbarProps>): JSX.Element {
  const selectedCount = selectedFlashcardIds.length;

  return (
    <TooltipProvider>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <SearchInput
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            placeholder="Search front, back, or folder path…"
            aria-label="Search flashcards"
            className="flex-1"
          />
          {/* Phones show the short label; the aria-label contains it. */}
          <Button
            type="button"
            onClick={onOpenCreateDialog}
            aria-label="Create flashcard"
          >
            <CopyPlus className="size-4" />
            <span className="sm:hidden">Create</span>
            <span className="max-sm:hidden">Create flashcard</span>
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
          ) : triage.suggestionCount > 0 ? (
            <>
              <p className="whitespace-nowrap text-sm text-muted-foreground">
                {triage.suggestionCount === 1
                  ? "1 suggestion on this page"
                  : `${triage.suggestionCount} suggestions on this page`}
              </p>
              <div className="ml-auto flex items-center">
                <ToolbarClearButton
                  label="Clear suggestions"
                  onClick={triage.onClear}
                />
              </div>
            </>
          ) : (
            <>
              {folderFilter}
              <ManageFilterSelect
                filter={filter}
                onFilterChange={onFilterChange}
              />
              {/* Phones show the icon; the tooltip and aria-label name it. */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="ml-auto shrink-0"
                    aria-label="Analyze this page"
                    disabled={triage.analyzing}
                    onClick={triage.onAnalyze}
                  >
                    {triage.analyzing ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Sparkles className="size-4" />
                    )}
                    <span className="max-sm:hidden">
                      {triage.analyzing ? "Analyzing…" : "Analyze"}
                    </span>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  Find duplicate, low-value, and badly written cards on this
                  page
                </TooltipContent>
              </Tooltip>
            </>
          )}
        </div>
      </div>
    </TooltipProvider>
  );
}
