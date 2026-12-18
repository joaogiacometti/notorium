"use client";

import dynamic from "next/dynamic";
import { type ComponentProps, Fragment } from "react";
import {
  DocumentFormatLabel,
  DocumentIcon,
  type DocumentIconTarget,
} from "@/components/documents/document-kind-icons";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import type { KatexHtml as KatexHtmlType } from "@/components/shared/katex-html";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { formatFolderPath } from "@/features/folders/paths";
import type { SearchData } from "@/features/search/types";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import {
  type FlashcardListContext,
  getDocumentDetailHref,
  getFlashcardDetailHref,
  getNoteDetailHref,
} from "@/lib/navigation/detail-page-back-link";
import { documentSearchSnippet } from "@/lib/search/document-snippet";
import { renderSearchHighlightedText } from "@/lib/search/highlight";

/** Starts loading snippet math; search calls it on open, before results arrive. */
export function loadSearchMath() {
  return import("@/components/shared/katex-html");
}

// KaTeX is large and only snippets with formulas need it, so it stays out of
// the app shell that always renders search.
const KatexHtml = dynamic<ComponentProps<typeof KatexHtmlType>>(
  () => loadSearchMath().then((module) => module.KatexHtml),
  { ssr: false },
);

type SearchNote = SearchData["notes"][number];
type SearchFlashcard = SearchData["flashcards"][number];

const RESULT_ITEM_CLASS = "flex flex-col items-start gap-1 transition-colors";
const FOLDER_LABEL_CLASS =
  "flex min-w-0 max-w-[45%] items-center gap-1 overflow-hidden text-xs text-muted-foreground";

interface NoteResultGroupProps {
  notes: SearchNote[];
  highlightQuery: string;
  onSelect: (href: string) => void;
}

export function NoteResultGroup({
  notes,
  highlightQuery,
  onSelect,
}: Readonly<NoteResultGroupProps>) {
  if (notes.length === 0) {
    return null;
  }
  return (
    <CommandGroup heading="Notes">
      {notes.map((n) => (
        <CommandItem
          key={n.id}
          value={n.id}
          onSelect={() => onSelect(getNoteDetailHref(n.folderId, n.id))}
          className={RESULT_ITEM_CLASS}
        >
          <DocumentResultHeading
            document={{ kind: "note" }}
            title={n.title}
            folderName={n.folderName}
            highlightQuery={highlightQuery}
          />
          {n.content && (
            <ResultSnippet
              value={n.content}
              highlightQuery={highlightQuery}
              maxLength={LIMITS.contentPreviewTruncate}
            />
          )}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

interface DocumentResultGroupProps {
  heading: string;
  documents: Array<{
    id: string;
    title: string;
    folderId: string;
    folderName: string;
    /** Kind (and file type) for the icon and the detail link. */
    icon: Exclude<DocumentIconTarget, { kind: "note" }>;
  }>;
  highlightQuery: string;
  onSelect: (href: string) => void;
}

/**
 * Title-only results of one document kind (files, quizzes): icon, title, and
 * folder, opening the document's page.
 *
 * @example <DocumentResultGroup heading="Quizzes" documents={quizzes.map(...)} highlightQuery={q} onSelect={go} />
 */
export function DocumentResultGroup({
  heading,
  documents,
  highlightQuery,
  onSelect,
}: Readonly<DocumentResultGroupProps>) {
  if (documents.length === 0) {
    return null;
  }
  return (
    <CommandGroup heading={heading}>
      {documents.map((document) => (
        <CommandItem
          key={document.id}
          value={document.id}
          onSelect={() =>
            onSelect(
              getDocumentDetailHref({
                kind: document.icon.kind,
                folderId: document.folderId,
                id: document.id,
              }),
            )
          }
          className={RESULT_ITEM_CLASS}
        >
          <DocumentResultHeading
            document={document.icon}
            title={document.title}
            folderName={document.folderName}
            highlightQuery={highlightQuery}
          />
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

interface FlashcardResultGroupProps {
  flashcards: SearchFlashcard[];
  highlightQuery: string;
  /** The flashcards list scope a result's back link returns to. */
  listContext?: FlashcardListContext;
  onSelect: (href: string) => void;
}

export function FlashcardResultGroup({
  flashcards,
  highlightQuery,
  listContext,
  onSelect,
}: Readonly<FlashcardResultGroupProps>) {
  if (flashcards.length === 0) {
    return null;
  }
  return (
    <CommandGroup heading="Flashcards">
      {flashcards.map((fc) => (
        <CommandItem
          key={fc.id}
          value={fc.id}
          onSelect={() => onSelect(getFlashcardDetailHref(fc.id, listContext))}
          className={RESULT_ITEM_CLASS}
        >
          <div className="flex w-full min-w-0 items-center gap-2">
            <CONCEPT_ICONS.flashcards className="!size-4 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">
              <ResultSnippet
                value={fc.front}
                highlightQuery={highlightQuery}
                maxLength={80}
                bare
              />
            </span>
            <span className={FOLDER_LABEL_CLASS}>
              <span className="shrink-0">in</span>
              <span className="block flex-1 truncate">
                {formatFolderPath(fc.folderPath)}
              </span>
            </span>
          </div>
          {fc.back && (
            <ResultSnippet
              value={fc.back}
              highlightQuery={highlightQuery}
              maxLength={120}
            />
          )}
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

interface DocumentResultHeadingProps {
  document: DocumentIconTarget;
  title: string;
  folderName: string;
  highlightQuery: string;
}

function DocumentResultHeading({
  document,
  title,
  folderName,
  highlightQuery,
}: Readonly<DocumentResultHeadingProps>) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2">
      <DocumentIcon
        document={document}
        className="!size-4 text-muted-foreground"
      />
      <span className="min-w-0 flex-1 truncate">
        {renderSearchHighlightedText(title, highlightQuery)}
      </span>
      <DocumentFormatLabel document={document} />
      <span className={FOLDER_LABEL_CLASS}>
        <span className="shrink-0">in</span>
        <span className="block min-w-0 flex-1 truncate">
          {renderSearchHighlightedText(folderName, highlightQuery)}
        </span>
      </span>
    </div>
  );
}

interface ResultSnippetProps {
  value: RichTextDocument;
  highlightQuery: string;
  maxLength: number;
  bare?: boolean;
}

function ResultSnippet({
  value,
  highlightQuery,
  maxLength,
  bare = false,
}: Readonly<ResultSnippetProps>) {
  const { segments, before, after } = documentSearchSnippet(
    value,
    highlightQuery,
    maxLength,
  );
  const highlighted = (
    <>
      {before && "…"}
      {segments.map((segment, index) =>
        segment.kind === "math" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are derived from the document and never reorder.
          <KatexHtml key={index} latex={segment.latex} display={false} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are derived from the document and never reorder.
          <Fragment key={index}>
            {renderSearchHighlightedText(segment.text, highlightQuery)}
          </Fragment>
        ),
      )}
      {after && "…"}
    </>
  );
  if (bare) {
    return highlighted;
  }
  return (
    <span className="pl-6 text-xs text-muted-foreground line-clamp-1">
      {highlighted}
    </span>
  );
}
