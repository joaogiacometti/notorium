"use client";

import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { startQuizGeneration } from "@/components/quizzes/quiz-generation-store";
import {
  materialChars,
  QuizSourceList,
  quizPdfTextQuery,
  toPdfRead,
} from "@/components/quizzes/quiz-source-list";
import { FormDialogFooter } from "@/components/shared/form-dialog-footer";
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
import {
  DEFAULT_QUIZ_LENGTH,
  QUIZ_LENGTH_OPTIONS,
  QUIZ_LENGTHS,
  type QuizLength,
} from "@/features/quizzes/contract";
import type { QuizSources } from "@/features/quizzes/types";
import { quizSourcesQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { useGuardedRouter } from "@/lib/navigation/use-leave-guard";
import { cn } from "@/lib/utils";

const LENGTH_LABELS = {
  short: "Short",
  medium: "Medium",
  long: "Long",
} as const;

interface CreateQuizDialogProps {
  folderId: string;
  onClose: () => void;
}

/**
 * Picks the notes, PDFs, and length of a new quiz, then closes while the quiz
 * generates in the background (see `startQuizGeneration`).
 *
 * @example {target ? <CreateQuizDialog folderId={target.folderId} onClose={clear} /> : null}
 */
export function CreateQuizDialog({
  folderId,
  onClose,
}: Readonly<CreateQuizDialogProps>) {
  const sources = useQuery(quizSourcesQuery(folderId));

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Create quiz</DialogTitle>
          <DialogDescription>
            Multiple-choice questions from notes and PDFs in this folder and its
            subfolders.
          </DialogDescription>
        </DialogHeader>
        {sources.isError ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            Couldn't load this folder's notes and PDFs.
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
        ) : sources.data && !sources.isFetching ? (
          <CreateQuizForm
            folderId={folderId}
            sources={sources.data}
            onStarted={onClose}
          />
        ) : (
          <div role="status" className="flex justify-center py-8">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
            <span className="sr-only">Loading notes and PDFs…</span>
          </div>
        )}
      </DialogContent>
    </Dialog>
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
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(sources.notes.map((note) => note.id)),
  );
  const [length, setLength] = useState<QuizLength>(DEFAULT_QUIZ_LENGTH);
  const [title, setTitle] = useState("");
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

  if (sources.notes.length === 0 && sources.pdfs.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
        This folder has no notes or PDFs yet. Add some here or in a subfolder,
        then generate a quiz from them.
      </p>
    );
  }

  const noteIds = sources.notes
    .map((note) => note.id)
    .filter((id) => selected.has(id));
  const pdfs = selectedPdfs.flatMap((pdf) => {
    const read = pdfReads.get(pdf.id);
    return read?.status === "ready" ? [{ id: pdf.id, text: read.text }] : [];
  });
  const chars = materialChars(sources, selected, pdfReads);
  const canGenerate =
    noteIds.length + selectedPdfs.length > 0 &&
    noteIds.length <= LIMITS.quizSourceNotesMax &&
    selectedPdfs.length <= LIMITS.quizSourcePdfsMax &&
    pdfs.length === selectedPdfs.length &&
    chars <= LIMITS.quizMaterialMaxChars;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!canGenerate) return;
        void startQuizGeneration(
          {
            folderId,
            noteIds,
            pdfs,
            length,
            title: title.trim() || undefined,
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
          onSelectedChange={setSelected}
          pdfReads={pdfReads}
          chars={chars}
        />
        <QuizLengthPicker value={length} onChange={setLength} />
        <Field>
          <FieldLabel htmlFor="quiz-title">Title (optional)</FieldLabel>
          <Input
            id="quiz-title"
            value={title}
            maxLength={LIMITS.quizTitleMax}
            placeholder="Named from the notes when empty"
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <FormDialogFooter
          pending={false}
          idleLabel="Generate quiz"
          pendingLabel="Generating…"
          disabled={!canGenerate}
        />
      </FieldGroup>
    </form>
  );
}

function QuizLengthPicker({
  value,
  onChange,
}: Readonly<{ value: QuizLength; onChange: (length: QuizLength) => void }>) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Length</legend>
      <div className="grid grid-cols-3 gap-2">
        {QUIZ_LENGTH_OPTIONS.map((option) => {
          const selected = option === value;
          const { min, max } = QUIZ_LENGTHS[option];
          return (
            <button
              key={option}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(option)}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-md border px-3 py-2 text-sm transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                selected && "border-primary bg-muted hover:bg-muted",
              )}
            >
              <span className="font-medium">{LENGTH_LABELS[option]}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {min}–{max} questions
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
