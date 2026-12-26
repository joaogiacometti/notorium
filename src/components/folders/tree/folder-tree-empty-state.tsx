"use client";

import { FolderPlusIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@/components/ui/button";

interface FolderTreeEmptyStateProps {
  onCreateFolder: () => void;
}

/**
 * Renders the folder tree's empty state and first-folder action.
 *
 * @example
 * <FolderTreeEmptyState onCreateFolder={openCreateFolder} />
 */
export function FolderTreeEmptyState({
  onCreateFolder,
}: Readonly<FolderTreeEmptyStateProps>) {
  return (
    <div className="mt-1 rounded-lg border border-dashed border-muted-foreground/45 bg-muted/20 p-4 text-center">
      <p className="text-sm text-muted-foreground">
        Keep notes, files, quizzes and concept maps together by subject.
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="mt-3 gap-1.5"
        onClick={onCreateFolder}
      >
        <FolderPlusIcon aria-hidden />
        Create your first folder
      </Button>
    </div>
  );
}
