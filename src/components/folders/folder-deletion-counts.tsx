"use client";

import { FolderIcon } from "@phosphor-icons/react/ssr";
import type { UseQueryResult } from "@tanstack/react-query";
import { DOCUMENT_KIND_ICONS } from "@/components/documents/document-kind-icons";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { IconComponent } from "@/components/shared/icon-component";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { FolderDeletionSummary } from "@/features/folders/types";

const COUNT_ROWS = [
  { key: "nestedFolderCount", label: "Nested folders", icon: FolderIcon },
  { key: "noteCount", label: "Notes", icon: DOCUMENT_KIND_ICONS.note },
  { key: "fileCount", label: "Files", icon: DOCUMENT_KIND_ICONS.file },
  { key: "quizCount", label: "Quizzes", icon: DOCUMENT_KIND_ICONS.quiz },
  {
    key: "conceptMapCount",
    label: "Concept maps",
    icon: DOCUMENT_KIND_ICONS.map,
  },
  {
    key: "flashcardCount",
    label: "Flashcards",
    icon: CONCEPT_ICONS.flashcards,
  },
] as const satisfies ReadonlyArray<{
  key: keyof FolderDeletionSummary;
  label: string;
  icon: IconComponent;
}>;

interface FolderDeletionCountsProps {
  summary: UseQueryResult<FolderDeletionSummary>;
}

/**
 * Lists how many items deleting a folder removes across its subtree, falling
 * back to a generic warning with retry when the counts cannot be loaded.
 *
 * @example <FolderDeletionCounts summary={useQuery(folderDeletionSummaryQuery(id))} />
 */
export function FolderDeletionCounts({
  summary,
}: Readonly<FolderDeletionCountsProps>) {
  if (summary.isError) {
    return (
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>
          Nested folders and all associated notes, quizzes, concept maps,
          flashcards, and attachments will also be deleted.
        </p>
        <p className="flex items-center gap-2">
          Couldn't load what will be deleted.
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => void summary.refetch()}
          >
            Retry
          </Button>
        </p>
      </div>
    );
  }

  if (!summary.data) {
    return (
      // Shaped like the count rows: icon, label, number.
      <div
        className="divide-y divide-border/60"
        role="status"
        aria-label="Counting folder contents"
      >
        {["w-24", "w-16"].map((width) => (
          <div key={width} className="flex items-center gap-2 py-2">
            <Skeleton className="size-4.5" />
            <div className="flex h-5 flex-1 items-center">
              <Skeleton className={`h-3.5 ${width}`} />
            </div>
            <Skeleton className="h-3.5 w-6" />
          </div>
        ))}
      </div>
    );
  }

  const counts = summary.data;
  const rows = COUNT_ROWS.filter(({ key }) => counts[key] > 0);
  if (rows.length === 0) return null;

  return (
    <ul
      aria-label="Folder contents to delete"
      className="divide-y divide-border/60"
    >
      {rows.map(({ key, label, icon: Icon }) => (
        <li key={key} className="flex items-center gap-2 py-2 text-sm">
          <Icon className="size-4.5 text-muted-foreground" aria-hidden />
          <span className="flex-1">{label}</span>
          <span className="font-medium tabular-nums">
            {counts[key].toLocaleString("en-US")}
          </span>
        </li>
      ))}
    </ul>
  );
}
