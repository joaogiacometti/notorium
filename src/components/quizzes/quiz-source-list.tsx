"use client";

import { queryOptions, type UseQueryResult } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { DocumentIcon } from "@/components/documents/document-kind-icons";
import { extractPdfText } from "@/components/pdfs/pdf-document-text";
import {
  IndeterminateProgressBar,
  ProgressBar,
} from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { formatFolderPath } from "@/features/folders/paths";
import type { QuizSources } from "@/features/quizzes/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

/** Show the size bar once selection reaches 70% of the material cap. */
const METER_VISIBLE_SHARE = 0.7;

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

export interface QuizMaterialSummary {
  noteIds: string[];
  pdfs: Array<{ id: string; text: string }>;
  share: number;
  over: boolean;
  reading: boolean;
  /** Blocking reason shown in the meter when the selection cannot be sent. */
  problem: string | null;
  canGenerate: boolean;
}

/**
 * Summarizes the selected notes and PDFs once so the form's submit guard and
 * the source list's meter always agree on limits, readiness, and errors.
 *
 * @example const material = summarizeQuizMaterial(sources, selected, pdfReads);
 */
export function summarizeQuizMaterial(
  sources: QuizSources,
  selected: ReadonlySet<string>,
  pdfReads: ReadonlyMap<string, PdfRead>,
): QuizMaterialSummary {
  const selectedNotes = sources.notes.filter((note) => selected.has(note.id));
  const selectedPdfs = sources.pdfs.filter((pdf) => selected.has(pdf.id));
  const noteIds = selectedNotes.map((note) => note.id);
  const pdfs = selectedPdfs.flatMap((pdf) => {
    const read = pdfReads.get(pdf.id);
    return read?.status === "ready" ? [{ id: pdf.id, text: read.text }] : [];
  });

  let chars = 0;
  for (const note of selectedNotes) chars += note.chars;
  for (const read of pdfReads.values()) {
    if (read.status === "ready") chars += read.text.length;
    if (read.status === "tooLong") chars += read.chars;
  }

  const share = chars / LIMITS.quizMaterialMaxChars;
  const over = chars > LIMITS.quizMaterialMaxChars;
  const reading = [...pdfReads.values()].some(
    (read) => read.status === "reading",
  );
  const allPdfsReady = pdfs.length === selectedPdfs.length;
  const hasSelection = noteIds.length + selectedPdfs.length > 0;
  const problem = selectionProblem({
    over,
    noteCount: noteIds.length,
    pdfCount: selectedPdfs.length,
    emptyText: hasSelection && allPdfsReady && chars === 0,
  });

  return {
    noteIds,
    pdfs,
    share,
    over,
    reading,
    problem,
    canGenerate: hasSelection && allPdfsReady && problem === null,
  };
}

function selectionProblem({
  over,
  noteCount,
  pdfCount,
  emptyText,
}: {
  over: boolean;
  noteCount: number;
  pdfCount: number;
  emptyText: boolean;
}): string | null {
  if (over) return "Too much material, clear some";
  if (pdfCount > LIMITS.quizSourcePdfsMax) {
    return `Select at most ${LIMITS.quizSourcePdfsMax} PDFs`;
  }
  if (noteCount > LIMITS.quizSourceNotesMax) {
    return `Select at most ${LIMITS.quizSourceNotesMax} notes`;
  }
  if (emptyText) return "Selected notes have no text";
  return null;
}

interface QuizSourceListProps {
  sources: QuizSources;
  selected: ReadonlySet<string>;
  useAll: boolean;
  onUseAllChange: (useAll: boolean) => void;
  onSelectedChange: (selected: Set<string>) => void;
  /** Reads of the selected PDFs, by PDF id. */
  pdfReads: ReadonlyMap<string, PdfRead>;
  material: QuizMaterialSummary;
}

type SourceRow =
  | {
      kind: "note";
      id: string;
      title: string;
      subPath: string;
      chars: number;
    }
  | {
      kind: "pdf";
      id: string;
      title: string;
      subPath: string;
    };

/**
 * The notes and PDFs a quiz is generated from, ordered by folder then title.
 * When `useAll` is on, the full list collapses to a quiet summary unless a PDF
 * fails to read; the size meter appears only near or over the limit.
 *
 * @example <QuizSourceList sources={sources} selected={ids} useAll={useAll} onUseAllChange={setUseAll} onSelectedChange={setIds} pdfReads={reads} material={material} />
 */
export function QuizSourceList({
  sources,
  selected,
  useAll,
  onUseAllChange,
  onSelectedChange,
  pdfReads,
  material,
}: Readonly<QuizSourceListProps>) {
  const { notes, pdfs } = sources;
  const totalSources = notes.length + pdfs.length;
  const danger = getStatusToneClasses("danger");
  const rows: SourceRow[] = [
    ...notes.map((note) => ({ kind: "note" as const, ...note })),
    ...pdfs.map((pdf) => ({ kind: "pdf" as const, ...pdf })),
  ].sort(
    (left, right) =>
      left.subPath.localeCompare(right.subPath) ||
      left.title.localeCompare(right.title),
  );
  const problemRows = useAll
    ? rows.filter((row) => {
        if (row.kind !== "pdf") return false;
        const status = pdfReads.get(row.id)?.status;
        return (
          status === "failed" || status === "empty" || status === "tooLong"
        );
      })
    : [];

  function toggle(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectedChange(next);
  }

  const showBar = material.over || material.share >= METER_VISIBLE_SHARE;
  const statusText =
    material.problem ??
    (!material.reading && showBar
      ? `${Math.round(material.share * 100)}% of the limit`
      : null);

  return (
    <fieldset aria-labelledby="quiz-material-label" className="space-y-2">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <span id="quiz-material-label" className="text-sm font-medium">
          Material
        </span>
        {totalSources > 1 ? (
          <label
            htmlFor="quiz-use-all"
            className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground"
          >
            Use all
            <Switch
              id="quiz-use-all"
              size="sm"
              checked={useAll}
              onCheckedChange={onUseAllChange}
            />
          </label>
        ) : null}
      </div>

      {useAll ? (
        <AllSourcesSummary
          noteCount={notes.length}
          pdfCount={pdfs.length}
          problemRows={problemRows}
          pdfReads={pdfReads}
        />
      ) : (
        <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
          {rows.map((row) => (
            <SourceRowItem
              key={row.id}
              row={row}
              checked={selected.has(row.id)}
              read={row.kind === "pdf" ? pdfReads.get(row.id) : undefined}
              onToggle={(checked) => toggle(row.id, checked)}
            />
          ))}
        </ul>
      )}

      {material.reading && !material.problem ? (
        <IndeterminateProgressBar label="Reading PDFs" />
      ) : statusText ? (
        <div className="flex items-center gap-3">
          {showBar ? (
            <ProgressBar
              value={material.share}
              fillClassName={material.over ? danger.fill : undefined}
              className="flex-1"
            />
          ) : null}
          <p
            role="status"
            className={cn(
              "flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground tabular-nums",
              material.problem && danger.text,
            )}
          >
            {statusText}
          </p>
        </div>
      ) : null}
    </fieldset>
  );
}

function AllSourcesSummary({
  noteCount,
  pdfCount,
  problemRows,
  pdfReads,
}: Readonly<{
  noteCount: number;
  pdfCount: number;
  problemRows: readonly SourceRow[];
  pdfReads: ReadonlyMap<string, PdfRead>;
}>) {
  return (
    <div className="divide-y rounded-lg border">
      <div className="px-3 py-2 text-sm text-muted-foreground">
        {formatSourceSummary(noteCount, pdfCount)}
      </div>
      {problemRows.map((row) => (
        <div key={row.id} className="flex items-center py-2 pl-3">
          <DocumentIcon
            document={{ kind: "file", type: "pdf" }}
            className="mr-3 size-4 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1 truncate text-sm">
            {row.title || "Untitled"}
          </span>
          <PdfReadStatus read={pdfReads.get(row.id)} />
        </div>
      ))}
    </div>
  );
}

function SourceRowItem({
  row,
  checked,
  read,
  onToggle,
}: Readonly<{
  row: SourceRow;
  checked: boolean;
  read: PdfRead | undefined;
  onToggle: (checked: boolean) => void;
}>) {
  return (
    <li className="flex items-center hover:bg-muted/50">
      <label
        htmlFor={`quiz-source-${row.id}`}
        className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2"
      >
        <Checkbox
          id={`quiz-source-${row.id}`}
          checked={checked}
          onCheckedChange={(next) => onToggle(next === true)}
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
          {row.kind === "pdf" ? <span className="sr-only">, PDF</span> : null}
        </span>
        {row.subPath ? (
          <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">
            {formatFolderPath(row.subPath)}
          </span>
        ) : null}
      </label>
      {row.kind === "pdf" ? (
        <PdfReadStatus read={read} />
      ) : row.chars === 0 ? (
        <span className="shrink-0 pr-3 text-xs text-muted-foreground">
          Empty
        </span>
      ) : null}
    </li>
  );
}

function formatSourceSummary(noteCount: number, pdfCount: number): string {
  const parts: string[] = [];
  if (noteCount > 0) {
    parts.push(`${noteCount} ${noteCount === 1 ? "note" : "notes"}`);
  }
  if (pdfCount > 0) {
    parts.push(`${pdfCount} ${pdfCount === 1 ? "PDF" : "PDFs"}`);
  }
  return `All ${parts.join(" and ")} selected`;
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
        <Loader2
          aria-hidden="true"
          className="size-4 motion-safe:animate-spin text-muted-foreground"
        />
        <span className="sr-only">Reading text</span>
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
