"use client";

import { Layers } from "lucide-react";
import { Fragment } from "react";
import {
  DocumentFormatLabel,
  DocumentIcon,
  type DocumentIconTarget,
} from "@/components/documents/document-kind-icons";
import { KatexHtml } from "@/components/shared/katex-html";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import type { SearchData } from "@/features/search/types";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import {
  getDocumentDetailHref,
  getFlashcardDetailHref,
  getNoteDetailHref,
} from "@/lib/navigation/detail-page-back-link";
import { documentSearchSnippet } from "@/lib/search/document-snippet";
import { renderSearchHighlightedText } from "@/lib/search/highlight";

type SearchNote = SearchData["notes"][number];
type SearchFile = SearchData["files"][number];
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

interface FileResultGroupProps {
  files: SearchFile[];
  highlightQuery: string;
  onSelect: (href: string) => void;
}

export function FileResultGroup({
  files,
  highlightQuery,
  onSelect,
}: Readonly<FileResultGroupProps>) {
  if (files.length === 0) {
    return null;
  }
  return (
    <CommandGroup heading="Files">
      {files.map((p) => (
        <CommandItem
          key={p.id}
          value={p.id}
          onSelect={() =>
            onSelect(
              getDocumentDetailHref({
                kind: "file",
                folderId: p.folderId,
                id: p.id,
              }),
            )
          }
          className={RESULT_ITEM_CLASS}
        >
          <DocumentResultHeading
            document={{ kind: "file", type: p.type }}
            title={p.title}
            folderName={p.folderName}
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
  detailOptions: Parameters<typeof getFlashcardDetailHref>[1];
  onSelect: (href: string) => void;
}

export function FlashcardResultGroup({
  flashcards,
  highlightQuery,
  detailOptions,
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
          onSelect={() =>
            onSelect(getFlashcardDetailHref(fc.id, detailOptions))
          }
          className={RESULT_ITEM_CLASS}
        >
          <div className="flex w-full min-w-0 items-center gap-2">
            <Layers className="!size-4 text-muted-foreground" />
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
              <span className="block flex-1 truncate">{fc.folderPath}</span>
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
      {before && "..."}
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
      {after && "..."}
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
