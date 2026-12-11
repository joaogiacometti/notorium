"use client";

import { queryOptions, type UseQueryResult } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { DocumentIcon } from "@/components/documents/document-kind-icons";
import { extractPdfText } from "@/components/pdfs/pdf-document-text";
import { ProgressBar } from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { QuizSources } from "@/features/quizzes/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

/**
 * A selected PDF's text as quiz material. Read once per stored file and kept
 * for a while after the dialog closes, so reopening it does not download the
 * PDF again.
 *
 * @example useQueries({ queries: pdfs.map((pdf) => quizPdfTextQuery(pdf.url)) });
 */
export function quizPdfTextQuery(url: string) {
  return queryOptions({
    queryKey: libraryKeys.quizPdfText(url),
    queryFn: () => extractPdfText(url, LIMITS.quizMaterialMaxChars),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Where reading a selected PDF stands; only `ready` text can be sent. */
export type PdfRead =
  | { status: "reading" }
  | { status: "failed"; retry: () => void }
  | { status: "empty" }
  | { status: "tooLong"; chars: number }
  | { status: "ready"; text: string };

/**
 * A PDF text query as quiz material.
 *
 * @example const reads = useQueries({ queries, combine: (results) => results.map(toPdfRead) });
 */
export function toPdfRead(result: UseQueryResult<string>): PdfRead {
  if (result.isPending) return { status: "reading" };
  if (result.isError) {
    return { status: "failed", retry: () => void result.refetch() };
  }
  const text = result.data;
  if (text.trim() === "") return { status: "empty" };
  if (text.length > LIMITS.quizMaterialMaxChars) {
    return { status: "tooLong", chars: text.length };
  }
  return { status: "ready", text };
}

/**
 * Selected material's length in the limit's unit: note text plus the text of
 * selected PDFs read so far.
 *
 * @example materialChars(sources, selected, reads) <= LIMITS.quizMaterialMaxChars
 */
export function materialChars(
  sources: QuizSources,
  selected: ReadonlySet<string>,
  pdfReads: ReadonlyMap<string, PdfRead>,
): number {
  let chars = 0;
  for (const note of sources.notes) {
    if (selected.has(note.id)) chars += note.chars;
  }
  for (const read of pdfReads.values()) {
    if (read.status === "ready") chars += read.text.length;
    if (read.status === "tooLong") chars += read.chars;
  }
  return chars;
}

interface QuizSourceListProps {
  sources: QuizSources;
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
  /** Reads of the selected PDFs, by PDF id. */
  pdfReads: ReadonlyMap<string, PdfRead>;
  /** `materialChars` of the selection. */
  chars: number;
}

interface SourceRow {
  kind: "note" | "pdf";
  id: string;
  title: string;
  subPath: string;
}

/**
 * The notes and PDFs a quiz is generated from, ordered by folder then title,
 * with a meter for the material limit so an oversized selection is fixed
 * before sending. Notes start selected; a PDF is read once it is checked.
 *
 * @example <QuizSourceList sources={sources} selected={ids} onSelectedChange={setIds} pdfReads={reads} chars={chars} />
 */
export function QuizSourceList({
  sources,
  selected,
  onSelectedChange,
  pdfReads,
  chars,
}: Readonly<QuizSourceListProps>) {
  const { notes } = sources;
  const share = chars / LIMITS.quizMaterialMaxChars;
  const over = share > 1;
  const reading = [...pdfReads.values()].some(
    (read) => read.status === "reading",
  );
  const danger = getStatusToneClasses("danger");
  const selectedNotes = notes.filter((note) => selected.has(note.id)).length;
  const allNotesChecked =
    selectedNotes === notes.length
      ? true
      : selectedNotes > 0
        ? "indeterminate"
        : false;
  const rows: SourceRow[] = [
    ...notes.map((note) => ({ kind: "note" as const, ...note })),
    ...sources.pdfs.map((pdf) => ({ kind: "pdf" as const, ...pdf })),
  ].sort(
    (left, right) =>
      left.subPath.localeCompare(right.subPath) ||
      left.title.localeCompare(right.title),
  );

  function toggle(ids: readonly string[], checked: boolean) {
    const next = new Set(selected);
    for (const id of ids) {
      if (checked) next.add(id);
      else next.delete(id);
    }
    onSelectedChange(next);
  }

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Material</legend>
      <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
        {notes.length > 0 ? (
          <li>
            <label
              htmlFor="quiz-notes-all"
              className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm font-medium hover:bg-muted/50"
            >
              <Checkbox
                id="quiz-notes-all"
                checked={allNotesChecked}
                onCheckedChange={(checked) =>
                  toggle(
                    notes.map((note) => note.id),
                    checked === true,
                  )
                }
              />
              All notes ({notes.length})
            </label>
          </li>
        ) : null}
        {rows.map((row) => (
          <li key={row.id} className="flex items-center hover:bg-muted/50">
            <label
              htmlFor={`quiz-source-${row.id}`}
              className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2"
            >
              <Checkbox
                id={`quiz-source-${row.id}`}
                checked={selected.has(row.id)}
                onCheckedChange={(checked) =>
                  toggle([row.id], checked === true)
                }
              />
              <DocumentIcon
                document={
                  row.kind === "pdf"
                    ? { kind: "file", type: "pdf" }
                    : { kind: "note" }
                }
                className="size-4 shrink-0 text-muted-foreground"
              />
              <span className="min-w-0 flex-1 truncate text-sm">
                {row.title || "Untitled"}
                {row.kind === "pdf" ? (
                  <span className="sr-only">, PDF</span>
                ) : null}
              </span>
              {row.subPath ? (
                <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">
                  {row.subPath.replaceAll("::", " / ")}
                </span>
              ) : null}
            </label>
            <PdfReadStatus read={pdfReads.get(row.id)} />
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-3">
        <ProgressBar
          value={share}
          fillClassName={over ? danger.fill : undefined}
          className="flex-1"
        />
        <p
          role="status"
          className={cn(
            "shrink-0 text-xs text-muted-foreground tabular-nums",
            over && danger.text,
          )}
        >
          {over
            ? "Too much material, clear some"
            : reading
              ? "Reading PDFs…"
              : `${Math.round(share * 100)}% of the limit`}
        </p>
      </div>
    </fieldset>
  );
}

const PDF_READ_PROBLEMS = {
  empty: "No selectable text",
  tooLong: "Too long for one quiz",
} as const;

// Nothing for an unselected or usable PDF; otherwise why it can't be used yet.
function PdfReadStatus({ read }: Readonly<{ read: PdfRead | undefined }>) {
  const danger = getStatusToneClasses("danger");
  if (!read || read.status === "ready") return null;
  if (read.status === "reading") {
    return (
      <span role="status" className="pr-3">
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
        <span className="sr-only">Reading text…</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1 pr-3 text-xs",
        danger.text,
      )}
    >
      {read.status === "failed" ? (
        <>
          Couldn't read
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0 text-xs"
            onClick={read.retry}
          >
            Retry
          </Button>
        </>
      ) : (
        PDF_READ_PROBLEMS[read.status]
      )}
    </span>
  );
}
