import Link from "next/link";
import { DocumentIcon } from "@/components/documents/document-kind-icons";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Skeleton } from "@/components/ui/skeleton";
import type { LibraryHit } from "@/features/assistant/library-search-contract";
import type { AssistantLibrarySearchPart } from "@/features/assistant/types";
import { getLibraryHitHref } from "@/features/assistant/utils";
import { formatFolderPath } from "@/features/folders/paths";

interface AssistantLibraryResultsProps {
  search: AssistantLibrarySearchPart;
  /** Runs when a result is opened, e.g. to minimize the chat on mobile. */
  onOpenHit?: () => void;
}

const HIT_KIND_LABELS: Record<LibraryHit["kind"], string> = {
  note: "Note",
  flashcard: "Flashcard",
};
const hitIconClass = "mt-0.5 size-4.5 shrink-0 text-muted-foreground";

/**
 * Links to the notes and flashcards a `searchLibrary` call found.
 * The model only summarizes; the links come from the result ids, so they
 * cannot point anywhere the search did not return.
 *
 * @example
 * <AssistantLibraryResults search={part} onOpenHit={minimizeOnMobile} />
 */
export function AssistantLibraryResults({
  search,
  onOpenHit,
}: Readonly<AssistantLibraryResultsProps>) {
  if (
    search.state === "input-streaming" ||
    search.state === "input-available"
  ) {
    return (
      <div role="status" className="space-y-1.5 py-1">
        <span className="sr-only">Searching your library</span>
        <div className="flex items-center gap-2">
          <Skeleton className="size-4.5 shrink-0 rounded-sm" />
          <Skeleton className="h-3.5 w-40" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="size-4.5 shrink-0 rounded-sm" />
          <Skeleton className="h-3.5 w-28" />
        </div>
      </div>
    );
  }

  if (search.state === "output-error") {
    return (
      <p className="text-xs text-muted-foreground">Library search failed.</p>
    );
  }

  if (search.state !== "output-available" || search.output.hits.length === 0) {
    return null;
  }

  return (
    <ul aria-label="Matches in your library" className="space-y-1">
      {search.output.hits.map((hit) => (
        <li key={`${hit.kind}:${hit.id}`}>
          <LibraryHitLink hit={hit} onOpen={onOpenHit} />
        </li>
      ))}
    </ul>
  );
}

function LibraryHitLink({
  hit,
  onOpen,
}: Readonly<{ hit: LibraryHit; onOpen?: () => void }>) {
  return (
    <Link
      href={getLibraryHitHref(hit)}
      onClick={onOpen}
      className="flex gap-2 rounded-lg border bg-background px-3 py-2 text-sm transition-colors hover:bg-muted/50"
    >
      {hit.kind === "note" ? (
        <DocumentIcon document={{ kind: "note" }} className={hitIconClass} />
      ) : (
        <CONCEPT_ICONS.flashcards aria-hidden className={hitIconClass} />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">
          <span className="sr-only">{HIT_KIND_LABELS[hit.kind]}: </span>
          {hit.title || "Untitled"}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {formatFolderPath(hit.folderPath)}
        </span>
        {hit.snippet ? (
          <span className="line-clamp-2 text-xs text-muted-foreground">
            {hit.snippet}
          </span>
        ) : null}
      </span>
    </Link>
  );
}
