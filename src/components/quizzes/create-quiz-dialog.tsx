"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { startQuizGeneration } from "@/components/quizzes/quiz-generation-store";
import {
  QuizSourceList,
  quizPdfTextQuery,
  summarizeQuizMaterial,
  toPdfRead,
} from "@/components/quizzes/quiz-source-list";
import { FolderSelect } from "@/components/shared/folder-select";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
import { useGlobalSearch } from "@/components/shared/global-search-context";
import { NotoMark } from "@/components/shared/noto";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FieldGroup } from "@/components/ui/field";
import type { FolderOption } from "@/features/folders/types";
import {
  DEFAULT_QUIZ_FORMAT,
  DEFAULT_QUIZ_LENGTH,
  QUIZ_FORMAT_OPTIONS,
  QUIZ_LENGTH_OPTIONS,
  QUIZ_LENGTHS,
  type QuizFormat,
  type QuizLength,
} from "@/features/quizzes/contract";
import type { QuizSources } from "@/features/quizzes/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import { useGuardedRouter } from "@/lib/navigation/use-leave-guard";
import { cn } from "@/lib/utils";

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

interface CreateQuizDialogProps {
  folderId?: string;
  /** When set, the dialog shows a folder picker preselected to `folderId`. */
  folders?: FolderOption[];
  open?: boolean;
  onClose: () => void;
}

/**
 * Picks the notes, PDFs, length, and format of a new quiz, then closes while the quiz
 * generates in the background (see `startQuizGeneration`).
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
          <Loader2
            aria-hidden="true"
            className="size-5 motion-safe:animate-spin text-muted-foreground"
          />
          <span className="sr-only">Loading material</span>
        </div>
      );
    }
    if (!sources.data.notes.length && !sources.data.pdfs.length) {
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
      <DialogContent className="sm:max-w-lg">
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
          ? "Add a note or PDF to this folder, then come back to make your quiz."
          : "Start with a note or a PDF. You can create your first folder as you go."}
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
  // Notes start selected; PDFs start clear, since checking one reads it.
  // When there are only notes (and more than one), start collapsed under "Use all".
  const [useAll, setUseAll] = useState(
    () => sources.pdfs.length === 0 && sources.notes.length > 1,
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(sources.notes.map((note) => note.id)),
  );
  const [length, setLength] = useState<QuizLength>(DEFAULT_QUIZ_LENGTH);
  const [format, setFormat] = useState<QuizFormat>(DEFAULT_QUIZ_FORMAT);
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
  const reads = useQueries({
    queries: selectedPdfs.map((pdf) => quizPdfTextQuery(pdf.url)),
    combine: (results) => results.map(toPdfRead),
  });
  const pdfReads = new Map(
    selectedPdfs.map((pdf, index) => [
      pdf.id,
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
        ]),
      );
    }
  }

  const material = summarizeQuizMaterial(sources, selected, pdfReads);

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
            length,
            format,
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
          pdfReads={pdfReads}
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
        <FormDialogFooter
          pending={false}
          idleLabel="Generate quiz"
          disabled={!material.canGenerate}
        />
      </FieldGroup>
    </form>
  );
}

function SegmentedPicker<T extends string>({
  legend,
  options,
  value,
  onChange,
}: Readonly<{
  legend: string;
  options: ReadonlyArray<{ value: T; label: string; hint: string }>;
  value: T;
  onChange: (value: T) => void;
}>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="grid grid-cols-3 gap-2">
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option.value)}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-md border px-3 py-2 text-center text-sm transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                selected && "border-primary bg-muted hover:bg-muted",
              )}
            >
              <span className="font-medium">{option.label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {option.hint}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * The selection after the source list refreshes: picks that no longer exist
 * drop out, new notes join as notes start selected, and under "Use all" new
 * PDFs join too.
 *
 * @example refreshSelection(selected, { before: cached, after: fresh, useAll: false });
 */
function refreshSelection(
  selected: ReadonlySet<string>,
  lists: { before: QuizSources; after: QuizSources; useAll: boolean },
): Set<string> {
  const { before, after, useAll } = lists;
  const known = new Set(
    [...before.notes, ...before.pdfs].map((item) => item.id),
  );
  const current = new Set(
    [...after.notes, ...after.pdfs].map((item) => item.id),
  );
  const added = [...after.notes, ...(useAll ? after.pdfs : [])]
    .map((item) => item.id)
    .filter((id) => !known.has(id));
  return new Set([...[...selected].filter((id) => current.has(id)), ...added]);
}
