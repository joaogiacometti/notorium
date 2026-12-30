"use client";

import { queryOptions, type UseQueryResult } from "@tanstack/react-query";
import { extractEpubText } from "@/components/epubs/epub-document-text";
import {
  extractPdfText,
  type PdfPageRange,
} from "@/components/pdfs/pdf-document-text";
import type { QuizSources } from "@/features/quizzes/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";

/** Raw page-range fields for one selected PDF; empty strings mean full PDF. */
export interface PdfPageRangeInput {
  from: string;
  to: string;
}

export type ParsedPdfPageRange =
  | { valid: true; range?: PdfPageRange; key: string }
  | { valid: false; message: string };

/**
 * Parses optional inclusive 1-based page bounds for a PDF. Empty inputs read
 * the whole PDF; invalid numbers or `from > to` return a validation error.
 *
 * @example parsePdfPageRange({ from: "10", to: "25" }); // { valid: true, range: { from: 10, to: 25 }, key: "10-25" }
 */
export function parsePdfPageRange(
  input?: PdfPageRangeInput,
): ParsedPdfPageRange {
  const rawFrom = input?.from.trim() ?? "";
  const rawTo = input?.to.trim() ?? "";
  if (!rawFrom && !rawTo) return { valid: true, key: "all" };
  const from = rawFrom ? parsePositivePage(rawFrom) : undefined;
  const to = rawTo ? parsePositivePage(rawTo) : undefined;
  if ((rawFrom && from === undefined) || (rawTo && to === undefined)) {
    return { valid: false, message: "Enter positive page numbers" };
  }
  if (from !== undefined && to !== undefined && from > to) {
    return { valid: false, message: "Start page must be ≤ end page" };
  }
  return {
    valid: true,
    range: { from, to },
    key: `${from ?? ""}-${to ?? ""}`,
  };
}

function parsePositivePage(raw: string): number | undefined {
  if (!/^\d+$/.test(raw)) return undefined;
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

/**
 * A selected PDF's text as quiz material. Read once per stored file + page
 * range and kept cached after the dialog closes.
 *
 * @example useQueries({ queries: pdfs.map((pdf) => quizPdfTextQuery(pdf.url)) });
 */
export function quizPdfTextQuery(
  url: string,
  parsed: { range?: PdfPageRange; key: string } = { key: "all" },
) {
  return queryOptions({
    queryKey: libraryKeys.quizPdfText(url, parsed.key),
    queryFn: ({ signal }) =>
      parsed.range
        ? extractPdfText(url, LIMITS.quizMaterialMaxChars, parsed.range, signal)
        : extractPdfText(url, LIMITS.quizMaterialMaxChars, undefined, signal),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/**
 * A selected EPUB's text as quiz material. Read once per stored file and
 * cached after the dialog closes.
 *
 * @example useQueries({ queries: epubs.map((epub) => quizEpubTextQuery(epub.url)) });
 */
export function quizEpubTextQuery(url: string) {
  return queryOptions({
    queryKey: libraryKeys.quizEpubText(url),
    queryFn: ({ signal }) =>
      extractEpubText(url, LIMITS.quizMaterialMaxChars, signal),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/** Where reading a selected PDF or EPUB stands; only `ready` text can be sent. */
export type FileRead =
  | { status: "reading" }
  | { status: "failed"; retry: () => void }
  | { status: "empty" }
  | { status: "tooLong"; chars: number }
  | { status: "ready"; text: string };

/**
 * A file text query as quiz material.
 *
 * @example const reads = useQueries({ queries, combine: (results) => results.map(toFileRead) });
 */
export function toFileRead(result: UseQueryResult<string>): FileRead {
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
  epubs: Array<{ id: string; text: string }>;
  share: number;
  over: boolean;
  reading: boolean;
  /** Blocking reason shown in the meter when the selection cannot be sent. */
  problem: string | null;
  canGenerate: boolean;
}

/**
 * Summarizes the selected notes, PDFs, and EPUBs once so the form's submit
 * guard and the source list's meter always agree on limits, readiness, and
 * errors.
 *
 * @example const material = summarizeQuizMaterial(sources, selected, fileReads);
 */
export function summarizeQuizMaterial(
  sources: QuizSources,
  selected: ReadonlySet<string>,
  fileReads: ReadonlyMap<string, FileRead>,
  hasInvalidRange = false,
): QuizMaterialSummary {
  const selectedNotes = sources.notes.filter((note) => selected.has(note.id));
  const selectedPdfs = sources.pdfs.filter((pdf) => selected.has(pdf.id));
  const selectedEpubs = (sources.epubs ?? []).filter((epub) =>
    selected.has(epub.id),
  );
  const noteIds = selectedNotes.map((note) => note.id);
  const pdfs = selectedPdfs.flatMap((pdf) => {
    const read = fileReads.get(pdf.id);
    return read?.status === "ready" ? [{ id: pdf.id, text: read.text }] : [];
  });
  const epubs = selectedEpubs.flatMap((epub) => {
    const read = fileReads.get(epub.id);
    return read?.status === "ready" ? [{ id: epub.id, text: read.text }] : [];
  });

  let chars = 0;
  for (const note of selectedNotes) chars += note.chars;
  for (const read of fileReads.values()) {
    if (read.status === "ready") chars += read.text.length;
    if (read.status === "tooLong") chars += read.chars;
  }

  const share = chars / LIMITS.quizMaterialMaxChars;
  const over = chars > LIMITS.quizMaterialMaxChars;
  const reading = [...fileReads.values()].some(
    (read) => read.status === "reading",
  );
  const allFilesReady =
    pdfs.length === selectedPdfs.length &&
    epubs.length === selectedEpubs.length;
  const hasSelection =
    noteIds.length + selectedPdfs.length + selectedEpubs.length > 0;
  const problem = selectionProblem({
    hasInvalidRange,
    over,
    noteCount: noteIds.length,
    pdfCount: selectedPdfs.length,
    epubCount: selectedEpubs.length,
    emptyText: hasSelection && allFilesReady && chars === 0,
  });

  return {
    noteIds,
    pdfs,
    epubs,
    share,
    over,
    reading,
    problem,
    canGenerate: hasSelection && allFilesReady && problem === null,
  };
}

function selectionProblem({
  hasInvalidRange,
  over,
  noteCount,
  pdfCount,
  epubCount,
  emptyText,
}: {
  hasInvalidRange: boolean;
  over: boolean;
  noteCount: number;
  pdfCount: number;
  epubCount: number;
  emptyText: boolean;
}): string | null {
  if (hasInvalidRange) return "Fix the invalid page range";
  if (over) {
    return pdfCount > 0
      ? "Too much material, clear some or pick a page range"
      : "Too much material, clear some";
  }
  if (pdfCount > LIMITS.quizSourcePdfsMax) {
    return `Select at most ${LIMITS.quizSourcePdfsMax} PDFs`;
  }
  if (epubCount > LIMITS.quizSourceEpubsMax) {
    return `Select at most ${LIMITS.quizSourceEpubsMax} books`;
  }
  if (noteCount > LIMITS.quizSourceNotesMax) {
    return `Select at most ${LIMITS.quizSourceNotesMax} notes`;
  }
  if (emptyText) return "Selected notes have no text";
  return null;
}
