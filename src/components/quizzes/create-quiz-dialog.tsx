"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { startQuizGeneration } from "@/components/quizzes/quiz-generation-store";
import { QuizSourceList } from "@/components/quizzes/quiz-source-list";
import {
  type FileRead,
  type PdfPageRangeInput,
  parsePdfPageRange,
  quizEpubTextQuery,
  quizPdfTextQuery,
  summarizeQuizMaterial,
  toFileRead,
} from "@/components/quizzes/quiz-source-material";
import { FolderSelect } from "@/components/shared/folder-select";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import { useGlobalSearch } from "@/components/shared/global-search-context";
import { NotoMark } from "@/components/shared/noto";
import { SegmentedPicker } from "@/components/shared/segmented-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { FolderOption } from "@/features/folders/types";
import {
  DEFAULT_QUIZ_DIFFICULTY,
  DEFAULT_QUIZ_FORMAT,
  DEFAULT_QUIZ_LENGTH,
  QUIZ_DIFFICULTY_OPTIONS,
  QUIZ_FORMAT_OPTIONS,
  QUIZ_LENGTH_OPTIONS,
  QUIZ_LENGTHS,
  type QuizDifficulty,
  type QuizFormat,
  type QuizLength,
} from "@/features/quizzes/contract";
import type { QuizSources } from "@/features/quizzes/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { useGuardedRouter } from "@/lib/navigation/use-leave-guard";

const LENGTH_LABELS = {
  short: "Short",
  medium: "Medium",
  long: "Long",
} as const satisfies Record<QuizLength, string>;

const LENGTH_OPTIONS = QUIZ_LENGTH_OPTIONS.map((value) => ({
  value,
  label: LENGTH_LABELS[value],
  hint: `${QUIZ_LENGTHS[value].min}–${QUIZ_LENGTHS[value].max} questions`,
}));

const FORMAT_LABELS = {
  auto: { label: "Auto", hint: "Best type per question" },
  multiple_choice: { label: "Multiple choice", hint: "Pick an option" },
  short_answer: { label: "Written", hint: "Write the answer" },
} as const satisfies Record<QuizFormat, { label: string; hint: string }>;

const FORMAT_OPTIONS = QUIZ_FORMAT_OPTIONS.map((value) => ({
  value,
  ...FORMAT_LABELS[value],
}));

const DIFFICULTY_LABELS = {
  balanced: { label: "Balanced", hint: "Core ideas and application" },
  challenging: { label: "Challenging", hint: "Exam-level problems" },
} as const satisfies Record<QuizDifficulty, { label: string; hint: string }>;

const DIFFICULTY_OPTIONS = QUIZ_DIFFICULTY_OPTIONS.map((value) => ({
  value,
  ...DIFFICULTY_LABELS[value],
}));

interface CreateQuizDialogProps {
  folderId?: string;
  /** When set, the dialog shows a folder picker preselected to `folderId`. */
  folders?: FolderOption[];
  open?: boolean;
  onClose: () => void;
}

/**
 * Picks the notes, PDFs, books, length, format, difficulty, and optional focus
 * of a new quiz, then closes while the quiz generates in the background (see
 * `startQuizGeneration`).
 *
 * @example {target ? <CreateQuizDialog folderId={target.folderId} onClose={clear} /> : null}
 */
export function CreateQuizDialog({
  folderId,
  folders,
  open = true,
  onClose,
}: Readonly<CreateQuizDialogProps>) {
  const [pickedFolderId, setPickedFolderId] = useState(folderId ?? "");
  const [wasOpen, setWasOpen] = useState(open);
  // The search palette keeps this dialog mounted, so pick up the active
  // folder as soon as it opens without fetching a previously picked folder.
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setPickedFolderId(folderId ?? "");
  }

  const activeFolderId = folders ? pickedFolderId : (folderId ?? "");
  const sources = useQuery({
    ...quizSourcesQuery(activeFolderId),
    enabled: open && activeFolderId.length > 0,
  });

  function renderBody() {
    if (!activeFolderId) {
      return folders?.length ? (
        <p className="text-sm text-muted-foreground">
          Choose a folder to pick material from.
        </p>
      ) : (
        <QuizNeedsMaterial onClose={onClose} />
      );
    }
    if (sources.isError) {
      return (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          Couldn't load material.
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => void sources.refetch()}
          >
            Retry
          </Button>
        </p>
      );
    }
    if (!sources.data) {
      return (
        <div role="status" className="flex justify-center py-8">
          <Spinner className="size-5 text-muted-foreground" />
          <span className="sr-only">Loading material</span>
        </div>
      );
    }
    const epubs = sources.data.epubs ?? [];
    if (
      !sources.data.notes.length &&
      !sources.data.pdfs.length &&
      !epubs.length
    ) {
      return <QuizNeedsMaterial folderId={activeFolderId} onClose={onClose} />;
    }
    return (
      <CreateQuizForm
        key={activeFolderId}
        folderId={activeFolderId}
        sources={sources.data}
        onStarted={onClose}
      />
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create quiz</DialogTitle>
          <DialogDescription>
            Multiple-choice and written questions from your material.
          </DialogDescription>
        </DialogHeader>
        {folders?.length ? (
          <FolderSelect
            value={pickedFolderId || null}
            onChange={(value) => setPickedFolderId(value ?? "")}
            folders={folders}
            id="quiz-folder"
          />
        ) : null}
        {renderBody()}
      </DialogContent>
    </Dialog>
  );
}

function QuizNeedsMaterial({
  folderId,
  onClose,
}: Readonly<{ folderId?: string; onClose: () => void }>) {
  const { openCreate } = useGlobalSearch();
  function start(dialog: "note" | "file") {
    onClose();
    openCreate(dialog, folderId);
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg bg-scene p-5 text-center">
      <NotoMark className="size-14" />
      <h3 className="text-lg font-bold">What should we quiz you on?</h3>
      <p className="max-w-xs text-sm text-muted-foreground">
        {folderId
          ? "Add a note, PDF, or book to this folder, then come back to make your quiz."
          : "Start with a note, PDF, or book. You can create your first folder as you go."}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button type="button" onClick={() => start("note")}>
          Create note
        </Button>
        <Button type="button" variant="outline" onClick={() => start("file")}>
          Add file
        </Button>
      </div>
    </div>
  );
}

interface CreateQuizFormProps {
  folderId: string;
  sources: QuizSources;
  onStarted: () => void;
}

function CreateQuizForm({
  folderId,
  sources,
  onStarted,
}: Readonly<CreateQuizFormProps>) {
  const router = useGuardedRouter();
  const queryClient = useQueryClient();
  const epubs = sources.epubs ?? [];
  // Notes start selected; files start clear, since checking one reads it.
  // When there are only notes (and more than one), start collapsed under "Use all".
  const [useAll, setUseAll] = useState(
    () =>
      sources.pdfs.length === 0 &&
      epubs.length === 0 &&
      sources.notes.length > 1,
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(sources.notes.map((note) => note.id)),
  );
  const [pdfRanges, setPdfRanges] = useState<Record<string, PdfPageRangeInput>>(
    {},
  );
  const [length, setLength] = useState<QuizLength>(DEFAULT_QUIZ_LENGTH);
  const [format, setFormat] = useState<QuizFormat>(DEFAULT_QUIZ_FORMAT);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>(
    DEFAULT_QUIZ_DIFFICULTY,
  );
  const [focus, setFocus] = useState("");
  // The form opens on the cached list while a fresh one loads, so the dialog
  // shows at once. When the fresh list differs, keep the picks that still
  // exist and select what is new the way a fresh form would.
  const [shownSources, setShownSources] = useState(sources);
  if (sources !== shownSources) {
    setShownSources(sources);
    setSelected(
      refreshSelection(selected, {
        before: shownSources,
        after: sources,
        useAll,
      }),
    );
  }
  const selectedPdfs = sources.pdfs.filter((pdf) => selected.has(pdf.id));
  const selectedEpubs = epubs.filter((epub) => selected.has(epub.id));
  const parsedPdfRanges = selectedPdfs.map((pdf) => ({
    pdf,
    parsed: parsePdfPageRange(pdfRanges[pdf.id]),
  }));
  const hasInvalidRange = parsedPdfRanges.some(({ parsed }) => !parsed.valid);
  const fileQueries = [
    ...parsedPdfRanges.flatMap(({ pdf, parsed }) =>
      parsed.valid
        ? [{ id: pdf.id, options: quizPdfTextQuery(pdf.url, parsed) }]
        : [],
    ),
    ...selectedEpubs.map((epub) => ({
      id: epub.id,
      options: quizEpubTextQuery(epub.url),
    })),
  ];
  const reads = useQueries({
    queries: fileQueries.map((entry) => entry.options),
    combine: (results) => results.map(toFileRead),
  });
  const fileReads = new Map<string, FileRead>(
    fileQueries.map((entry, index) => [
      entry.id,
      reads[index] ?? { status: "reading" as const },
    ]),
  );

  function handleUseAllChange(next: boolean) {
    setUseAll(next);
    if (next) {
      setSelected(
        new Set([
          ...sources.notes.map((note) => note.id),
          ...sources.pdfs.map((pdf) => pdf.id),
          ...epubs.map((epub) => epub.id),
        ]),
      );
    }
  }

  const material = summarizeQuizMaterial(
    sources,
    selected,
    fileReads,
    hasInvalidRange,
  );
  const trimmedFocus = focus.trim();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!material.canGenerate) return;
        void startQuizGeneration(
          {
            folderId,
            noteIds: material.noteIds,
            pdfs: material.pdfs,
            epubs: material.epubs,
            length,
            format,
            difficulty,
            ...(trimmedFocus ? { focus: trimmedFocus } : {}),
          },
          {
            queryClient,
            refresh: router.refresh,
            open: router.push,
          },
        );
        onStarted();
      }}
    >
      <FieldGroup className="gap-4">
        <QuizSourceList
          sources={sources}
          selected={selected}
          useAll={useAll}
          onUseAllChange={handleUseAllChange}
          onSelectedChange={setSelected}
          fileReads={fileReads}
          pdfRanges={pdfRanges}
          onPdfRangeChange={(id, next) =>
            setPdfRanges((current) => ({ ...current, [id]: next }))
          }
          material={material}
        />
        <SegmentedPicker
          legend="Length"
          options={LENGTH_OPTIONS}
          value={length}
          onChange={setLength}
        />
        <SegmentedPicker
          legend="Question format"
          options={FORMAT_OPTIONS}
          value={format}
          onChange={setFormat}
        />
        <SegmentedPicker
          legend="Difficulty"
          options={DIFFICULTY_OPTIONS}
          value={difficulty}
          onChange={setDifficulty}
        />
        <Field>
          <FieldLabel htmlFor="quiz-focus">Focus (optional)</FieldLabel>
          <Input
            id="quiz-focus"
            value={focus}
            maxLength={LIMITS.quizFocusMaxChars}
            placeholder="e.g. calculations, derivations, edge cases…"
            onChange={(event) => setFocus(event.target.value)}
          />
        </Field>
        <FormDialogFooter
          pending={false}
          idleLabel="Generate quiz"
          disabled={!material.canGenerate}
        />
      </FieldGroup>
    </form>
  );
}

/**
 * The selection after the source list refreshes: picks that no longer exist
 * drop out, new notes join as notes start selected, and under "Use all" new
 * files join too.
 *
 * @example refreshSelection(selected, { before: cached, after: fresh, useAll: false });
 */
function refreshSelection(
  selected: ReadonlySet<string>,
  lists: { before: QuizSources; after: QuizSources; useAll: boolean },
): Set<string> {
  const { before, after, useAll } = lists;
  const known = new Set(
    [...before.notes, ...before.pdfs, ...(before.epubs ?? [])].map(
      (item) => item.id,
    ),
  );
  const current = new Set(
    [...after.notes, ...after.pdfs, ...(after.epubs ?? [])].map(
      (item) => item.id,
    ),
  );
  const added = [
    ...after.notes,
    ...(useAll ? [...after.pdfs, ...(after.epubs ?? [])] : []),
  ]
    .map((item) => item.id)
    .filter((id) => !known.has(id));
  return new Set([...[...selected].filter((id) => current.has(id)), ...added]);
}
