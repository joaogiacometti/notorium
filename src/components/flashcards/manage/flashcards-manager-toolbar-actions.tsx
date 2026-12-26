"use client";

import {
  ArchiveIcon,
  ArrowBendUpRightIcon,
  ArrowCounterClockwiseIcon,
  BoxArrowUpIcon,
  ClockIcon,
  CopyIcon,
  TrashIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import type { JSX } from "react";
import type { BulkCardMarks } from "@/components/flashcards/manage/use-bulk-card-marks";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface ToolbarActionBarProps {
  isCopyingSelection: boolean;
  onCopySelection: () => void;
  onOpenBulkMoveDialog: () => void;
  onOpenBulkDeleteDialog: () => void;
  onOpenBulkResetDialog: () => void;
  onClearSelection: () => void;
  bulkMarks: BulkCardMarks;
}

interface ToolbarIconActionButtonProps {
  ariaLabel: string;
  className: string;
  disabled?: boolean;
  busy?: boolean;
  icon: JSX.Element;
  onClick: () => void;
}

function ToolbarIconActionButton({
  ariaLabel,
  className,
  disabled = false,
  busy = false,
  icon,
  onClick,
}: Readonly<ToolbarIconActionButtonProps>): JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onClick}
          disabled={disabled}
          aria-busy={busy || undefined}
          className={className}
          aria-label={ariaLabel}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{ariaLabel}</TooltipContent>
    </Tooltip>
  );
}

const actionClassName =
  "rounded-md text-muted-foreground hover:text-foreground";

/**
 * Bulk selection actions for the manage toolbar, shown while cards are selected.
 *
 * Example: {selectedIds.length > 0 ? <ToolbarActionBar ... /> : null}
 */
export function ToolbarActionBar({
  isCopyingSelection,
  onCopySelection,
  onOpenBulkMoveDialog,
  onOpenBulkDeleteDialog,
  onOpenBulkResetDialog,
  onClearSelection,
  bulkMarks,
}: Readonly<ToolbarActionBarProps>): JSX.Element {
  const { studyLater, archive } = bulkMarks.intents;

  return (
    // The tighter phone gap keeps every action on one row beside the count.
    <div className="ml-auto flex items-center gap-1 sm:gap-2">
      <ToolbarIconActionButton
        ariaLabel="Copy"
        onClick={onCopySelection}
        disabled={isCopyingSelection}
        busy={isCopyingSelection}
        className={actionClassName}
        icon={isCopyingSelection ? <Spinner /> : <CopyIcon aria-hidden />}
      />
      <ToolbarIconActionButton
        ariaLabel="Move"
        onClick={onOpenBulkMoveDialog}
        className={actionClassName}
        icon={<ArrowBendUpRightIcon aria-hidden />}
      />
      <ToolbarIconActionButton
        ariaLabel={studyLater === "clear" ? "Clear study later" : "Study later"}
        onClick={bulkMarks.applyStudyLater}
        disabled={bulkMarks.isSaving || studyLater === null}
        className={actionClassName}
        icon={<ClockIcon aria-hidden />}
      />
      <ToolbarIconActionButton
        ariaLabel={archive === "unarchive" ? "Unarchive" : "Archive"}
        onClick={bulkMarks.applyArchive}
        disabled={bulkMarks.isSaving}
        className={actionClassName}
        icon={
          archive === "unarchive" ? (
            <BoxArrowUpIcon aria-hidden />
          ) : (
            <ArchiveIcon aria-hidden />
          )
        }
      />
      <ToolbarIconActionButton
        ariaLabel="Reset"
        onClick={onOpenBulkResetDialog}
        className={actionClassName}
        icon={<ArrowCounterClockwiseIcon aria-hidden />}
      />
      <ToolbarIconActionButton
        ariaLabel="Delete"
        onClick={onOpenBulkDeleteDialog}
        className="rounded-md text-destructive hover:bg-destructive/10 hover:text-destructive"
        icon={<TrashIcon aria-hidden />}
      />
      <div className="hidden h-5 w-px bg-border/60 sm:block" />
      <ToolbarClearButton label="Clear selection" onClick={onClearSelection} />
    </div>
  );
}

/**
 * Ends a toolbar mode that replaced the filters (a selection, triage
 * suggestions), back to the plain list.
 *
 * @example
 * <ToolbarClearButton label="Clear selection" onClick={clearSelection} />
 */
export function ToolbarClearButton({
  label,
  onClick,
}: Readonly<{ label: string; onClick: () => void }>): JSX.Element {
  return (
    <ToolbarIconActionButton
      ariaLabel={label}
      onClick={onClick}
      className={actionClassName}
      icon={<XIcon aria-hidden weight="bold" className="size-4" />}
    />
  );
}
