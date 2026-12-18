"use client";

import {
  Archive,
  BroomSparkles,
  CircleDot,
  Clock,
  Flame,
  Loader2,
  Plus,
} from "lucide-react";
import type { JSX, ReactNode } from "react";
import {
  ToolbarActionBar,
  ToolbarClearButton,
} from "@/components/flashcards/manage/flashcards-manager-toolbar-actions";
import type { BulkCardMarks } from "@/components/flashcards/manage/use-bulk-card-marks";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import {
  ClearFilterButton,
  clearableTriggerClass,
} from "@/components/shared/clear-filter-button";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { SelectAllCheckedState } from "@/components/shared/manager-data-table-helpers";
import {
  OptionSelect,
  type SelectOption,
} from "@/components/shared/option-select";
import { SearchInput } from "@/components/shared/search-input";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { FlashcardManageFilter } from "@/features/flashcards/validation";
import { LIMITS } from "@/lib/config/limits";
import { cn } from "@/lib/utils";

interface FlashcardsManagerToolbarProps {
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  /** Folder scope control, shown beside the card filter. */
  folderFilter: ReactNode;
  selectedFlashcardIds: string[];
  selectAll?: {
    checked: SelectAllCheckedState;
    onToggle: (checked: boolean) => void;
    /** True when every matching card in the current scope is selected. */
    allMatchingSelected?: boolean;
    /** Inline escalation shown once the full page is selected and more cards match. */
    matchingAction?: {
      label: string;
      isLoading: boolean;
      onSelectAll: () => void;
    };
  };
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
    /** Suggestions on this page; while any show, they replace the toolbar. */
    suggestionCount: number;
    /** Drop the suggestions, back to the plain list. */
    onClear: () => void;
  };
}

// The default, unarchived cards, needs a value the select can hold.
const activeValue = "active";

const manageFilterOptions: SelectOption<
  FlashcardManageFilter | typeof activeValue
>[] = [
  { value: activeValue, label: "Active", icon: CircleDot },
  { value: "studyLater", label: "Study later", icon: Clock },
  { value: "struggling", label: "Struggling", icon: Flame },
  { value: "archived", label: "Archived", icon: Archive },
  { value: "all", label: "All cards", icon: CONCEPT_ICONS.flashcards },
];

// One pick-one list choice; the default, Active, is what review draws from.
function ManageFilterSelect({
  filter,
  onFilterChange,
  className,
}: Readonly<{
  filter?: FlashcardManageFilter;
  onFilterChange: (filter: FlashcardManageFilter | undefined) => void;
  className?: string;
}>): JSX.Element {
  return (
    <div className={cn("relative", className)}>
      <OptionSelect
        aria-label="Show cards"
        className={filter ? clearableTriggerClass : undefined}
        value={filter ?? activeValue}
        options={manageFilterOptions}
        onValueChange={(value) =>
          onFilterChange(value === activeValue ? undefined : value)
        }
      />
      {filter ? (
        <ClearFilterButton
          label="Show active cards"
          onClear={() => onFilterChange(undefined)}
        />
      ) : null}
    </div>
  );
}

export function FlashcardsManagerToolbar({
  searchQuery,
  onSearchQueryChange,
  folderFilter,
  selectedFlashcardIds,
  selectAll,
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

  if (selectedCount > 0) {
    return (
      <TooltipProvider>
        <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1">
          {selectAll ? (
            <div className="flex w-9 shrink-0 items-center justify-center pl-1 pr-1.5">
              <Checkbox
                checked={selectAll.checked}
                onCheckedChange={(checked) =>
                  selectAll.onToggle(Boolean(checked))
                }
                aria-label="Select all on this page"
                className="border-muted-foreground/70 data-[state=checked]:border-primary"
              />
            </div>
          ) : null}
          <p className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
            {selectAll?.allMatchingSelected
              ? `All ${selectedCount} selected`
              : `${selectedCount} selected`}
          </p>
          {selectAll?.matchingAction ? (
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="text-sm text-muted-foreground/60"
              >
                ·
              </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto px-0 has-[>svg]:px-0 text-sm font-medium tabular-nums [&_svg]:size-3.5"
                disabled={selectAll.matchingAction.isLoading}
                aria-busy={selectAll.matchingAction.isLoading || undefined}
                onClick={selectAll.matchingAction.onSelectAll}
              >
                <AsyncButtonContent
                  pending={selectAll.matchingAction.isLoading}
                  idleLabel={selectAll.matchingAction.label}
                />
              </Button>
            </div>
          ) : null}
          <ToolbarActionBar
            isCopyingSelection={isCopyingSelection}
            onCopySelection={onCopySelection}
            onOpenBulkMoveDialog={onOpenBulkMoveDialog}
            onOpenBulkDeleteDialog={onOpenBulkDeleteDialog}
            onOpenBulkResetDialog={onOpenBulkResetDialog}
            onClearSelection={onClearSelection}
            bulkMarks={bulkMarks}
          />
        </div>
      </TooltipProvider>
    );
  }

  if (triage.suggestionCount > 0) {
    return (
      <TooltipProvider>
        <div className="flex min-h-9 items-center gap-2">
          <p className="whitespace-nowrap text-sm text-muted-foreground tabular-nums">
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
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap">
        <SearchInput
          value={searchQuery}
          maxLength={LIMITS.searchQueryMax}
          onChange={(event) => onSearchQueryChange(event.target.value)}
          onClear={() => onSearchQueryChange("")}
          placeholder="Search flashcards…"
          aria-label="Search flashcards"
          className="order-1 min-w-0 flex-1"
        />
        {/* Phones show the short label; the aria-label contains it. */}
        <Button
          type="button"
          onClick={onOpenCreateDialog}
          aria-label="Create flashcard"
          className="order-2 shrink-0 md:order-5"
        >
          <Plus className="size-4" />
          <span className="sm:hidden">Create</span>
          <span className="max-sm:hidden">Create flashcard</span>
        </Button>
        <div className="order-3 flex w-full items-center gap-2 md:contents">
          <div className="min-w-0 flex-1 md:order-2 md:max-w-48 md:flex-initial">
            {folderFilter}
          </div>
          <ManageFilterSelect
            filter={filter}
            onFilterChange={onFilterChange}
            className="shrink-0 md:order-3"
          />
          {/* Narrow viewports show the icon; tooltip and aria-label name it. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="outline"
                className="ml-auto shrink-0 md:order-4 md:ml-0"
                aria-label="Analyze this page"
                aria-busy={triage.analyzing || undefined}
                disabled={triage.analyzing}
                onClick={triage.onAnalyze}
              >
                {triage.analyzing ? (
                  <Loader2
                    aria-hidden="true"
                    className="size-4 motion-safe:animate-spin"
                  />
                ) : (
                  <BroomSparkles aria-hidden="true" className="size-4" />
                )}
                <span className="max-lg:hidden">Analyze</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Find duplicate, low-value, and badly written cards on this page
            </TooltipContent>
          </Tooltip>
        </div>
      </div>
    </TooltipProvider>
  );
}
