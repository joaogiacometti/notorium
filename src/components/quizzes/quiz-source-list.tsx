"use client";

import { DocumentIcon } from "@/components/documents/document-kind-icons";
import {
  type FileRead,
  type PdfPageRangeInput,
  parsePdfPageRange,
  type QuizMaterialSummary,
} from "@/components/quizzes/quiz-source-material";
import {
  IndeterminateProgressBar,
  ProgressBar,
} from "@/components/shared/progress-bar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { formatFolderPath } from "@/features/folders/paths";
import type { QuizSources } from "@/features/quizzes/types";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

/** Show the size bar once selection reaches 70% of the material cap. */
const METER_VISIBLE_SHARE = 0.7;

interface QuizSourceListProps {
  sources: QuizSources;
  selected: ReadonlySet<string>;
  useAll: boolean;
  onUseAllChange: (useAll: boolean) => void;
  onSelectedChange: (selected: Set<string>) => void;
  /** Reads of the selected PDFs and EPUBs, by file id. */
  fileReads: ReadonlyMap<string, FileRead>;
  /** Optional page-range inputs for selected PDFs, by PDF id. */
  pdfRanges: Readonly<Record<string, PdfPageRangeInput>>;
  onPdfRangeChange: (id: string, next: PdfPageRangeInput) => void;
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
      kind: "pdf" | "epub";
      id: string;
      title: string;
      subPath: string;
    };

/**
 * The notes, PDFs, and EPUBs a quiz is generated from, ordered by folder then
 * title. Selected PDFs offer optional page bounds so long textbooks can be
 * quizzed section by section. When `useAll` is on, the full list collapses to
 * a quiet summary unless a file fails to read or exceeds the limit.
 *
 * @example <QuizSourceList sources={sources} selected={ids} useAll={useAll} onUseAllChange={setUseAll} onSelectedChange={setIds} fileReads={reads} pdfRanges={ranges} onPdfRangeChange={setRange} material={material} />
 */
export function QuizSourceList({
  sources,
  selected,
  useAll,
  onUseAllChange,
  onSelectedChange,
  fileReads,
  pdfRanges,
  onPdfRangeChange,
  material,
}: Readonly<QuizSourceListProps>) {
  const { notes, pdfs } = sources;
  const epubs = sources.epubs ?? [];
  const totalSources = notes.length + pdfs.length + epubs.length;
  const danger = getStatusToneClasses("danger");
  const rows: SourceRow[] = [
    ...notes.map((note) => ({ kind: "note" as const, ...note })),
    ...pdfs.map((pdf) => ({ kind: "pdf" as const, ...pdf })),
    ...epubs.map((epub) => ({ kind: "epub" as const, ...epub })),
  ].sort(
    (left, right) =>
      left.subPath.localeCompare(right.subPath) ||
      left.title.localeCompare(right.title),
  );
  const problemRows = useAll
    ? rows.filter((row) => {
        if (row.kind === "note") return false;
        const status = fileReads.get(row.id)?.status;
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
          epubCount={epubs.length}
          problemRows={problemRows}
          fileReads={fileReads}
        />
      ) : (
        <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
          {rows.map((row) => (
            <SourceRowItem
              key={row.id}
              row={row}
              checked={selected.has(row.id)}
              read={row.kind === "note" ? undefined : fileReads.get(row.id)}
              pageRange={row.kind === "pdf" ? pdfRanges[row.id] : undefined}
              onPageRangeChange={
                row.kind === "pdf"
                  ? (next) => onPdfRangeChange(row.id, next)
                  : undefined
              }
              onToggle={(checked) => toggle(row.id, checked)}
            />
          ))}
        </ul>
      )}

      {material.reading && !material.problem ? (
        <IndeterminateProgressBar
          label={
            epubs.some((epub) => selected.has(epub.id))
              ? "Reading files"
              : "Reading PDFs"
          }
        />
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
  epubCount,
  problemRows,
  fileReads,
}: Readonly<{
  noteCount: number;
  pdfCount: number;
  epubCount: number;
  problemRows: readonly SourceRow[];
  fileReads: ReadonlyMap<string, FileRead>;
}>) {
  return (
    <div className="divide-y rounded-lg border">
      <div className="px-3 py-2 text-sm text-muted-foreground">
        {formatSourceSummary(noteCount, pdfCount, epubCount)}
      </div>
      {problemRows.map((row) => (
        <div key={row.id} className="flex items-center py-2 pl-3">
          <DocumentIcon
            document={
              row.kind === "epub"
                ? { kind: "file", type: "epub" }
                : { kind: "file", type: "pdf" }
            }
            className="mr-3 size-4.5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1 truncate text-sm">
            {row.title || "Untitled"}
          </span>
          <FileReadStatus read={fileReads.get(row.id)} />
        </div>
      ))}
    </div>
  );
}

function SourceRowItem({
  row,
  checked,
  read,
  pageRange,
  onPageRangeChange,
  onToggle,
}: Readonly<{
  row: SourceRow;
  checked: boolean;
  read: FileRead | undefined;
  pageRange?: PdfPageRangeInput;
  onPageRangeChange?: (next: PdfPageRangeInput) => void;
  onToggle: (checked: boolean) => void;
}>) {
  const parsedRange =
    row.kind === "pdf" && checked ? parsePdfPageRange(pageRange) : undefined;
  const danger = getStatusToneClasses("danger");
  const from = pageRange?.from ?? "";
  const to = pageRange?.to ?? "";

  return (
    <li>
      <div className="flex items-center hover:bg-muted/50">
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
              row.kind === "note"
                ? { kind: "note" }
                : { kind: "file", type: row.kind }
            }
            className="size-4.5 shrink-0 text-muted-foreground"
          />
          <span className="min-w-0 flex-1 truncate text-sm">
            {row.title || "Untitled"}
            {row.kind === "pdf" ? <span className="sr-only">, PDF</span> : null}
            {row.kind === "epub" ? (
              <span className="sr-only">, EPUB</span>
            ) : null}
          </span>
          {row.subPath ? (
            <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">
              {formatFolderPath(row.subPath)}
            </span>
          ) : null}
        </label>
        {row.kind !== "note" ? (
          <FileReadStatus read={read} />
        ) : row.chars === 0 ? (
          <span className="shrink-0 pr-3 text-xs text-muted-foreground">
            Empty
          </span>
        ) : null}
      </div>
      {row.kind === "pdf" && checked && onPageRangeChange ? (
        <div className="flex flex-wrap items-center gap-2 border-t bg-muted/20 px-3 py-1.5 pl-10 text-xs text-muted-foreground">
          <span>Pages</span>
          <Input
            type="text"
            inputMode="numeric"
            aria-label={`Start page for ${row.title || "Untitled"}`}
            placeholder="All"
            value={from}
            onChange={(event) =>
              onPageRangeChange({ from: event.target.value, to })
            }
            className="h-7 w-16 px-2 text-xs tabular-nums"
          />
          <span aria-hidden>–</span>
          <Input
            type="text"
            inputMode="numeric"
            aria-label={`End page for ${row.title || "Untitled"}`}
            placeholder="End"
            value={to}
            onChange={(event) =>
              onPageRangeChange({ from, to: event.target.value })
            }
            className="h-7 w-16 px-2 text-xs tabular-nums"
          />
          {parsedRange && !parsedRange.valid ? (
            <span role="alert" className={danger.text}>
              {parsedRange.message}
            </span>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function formatSourceSummary(
  noteCount: number,
  pdfCount: number,
  epubCount: number,
): string {
  const parts: string[] = [];
  if (noteCount > 0) {
    parts.push(`${noteCount} ${noteCount === 1 ? "note" : "notes"}`);
  }
  if (pdfCount > 0) {
    parts.push(`${pdfCount} ${pdfCount === 1 ? "PDF" : "PDFs"}`);
  }
  if (epubCount > 0) {
    parts.push(`${epubCount} ${epubCount === 1 ? "book" : "books"}`);
  }
  if (parts.length <= 2) return `All ${parts.join(" and ")} selected`;
  return `All ${parts.slice(0, -1).join(", ")}, and ${parts.at(-1)} selected`;
}

const FILE_READ_PROBLEMS = {
  empty: "No selectable text",
  tooLong: "Too long for one quiz",
} as const;

// Nothing for an unselected or usable file; otherwise why it can't be used yet.
function FileReadStatus({ read }: Readonly<{ read: FileRead | undefined }>) {
  const danger = getStatusToneClasses("danger");
  if (!read || read.status === "ready") return null;
  if (read.status === "reading") {
    return (
      <span role="status" className="pr-3">
        <Spinner className="text-muted-foreground" />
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
        FILE_READ_PROBLEMS[read.status]
      )}
    </span>
  );
}
