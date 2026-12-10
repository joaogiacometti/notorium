"use client";

import { ProgressBar } from "@/components/shared/progress-bar";
import { Checkbox } from "@/components/ui/checkbox";
import type { QuizSourceNote } from "@/features/quizzes/types";
import { LIMITS } from "@/lib/config/limits";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

interface QuizSourceNotesProps {
  notes: readonly QuizSourceNote[];
  selected: ReadonlySet<string>;
  onSelectedChange: (selected: Set<string>) => void;
}

/**
 * The notes a quiz is generated from, all selected at first, with a meter
 * for the material limit so an oversized selection is fixed before sending.
 *
 * @example <QuizSourceNotes notes={notes} selected={ids} onSelectedChange={setIds} />
 */
export function QuizSourceNotes({
  notes,
  selected,
  onSelectedChange,
}: Readonly<QuizSourceNotesProps>) {
  const used = selectedMaterialChars(notes, selected);
  const share = used / LIMITS.quizMaterialMaxChars;
  const over = share > 1;
  const danger = getStatusToneClasses("danger");
  const allChecked =
    selected.size === notes.length
      ? true
      : selected.size > 0
        ? "indeterminate"
        : false;

  function toggle(id: string, checked: boolean) {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    onSelectedChange(next);
  }

  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm font-medium">Notes</legend>
      <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
        <li>
          <label
            htmlFor="quiz-notes-all"
            className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm font-medium hover:bg-muted/50"
          >
            <Checkbox
              id="quiz-notes-all"
              checked={allChecked}
              onCheckedChange={(checked) =>
                onSelectedChange(
                  new Set(checked === true ? notes.map((note) => note.id) : []),
                )
              }
            />
            All notes ({notes.length})
          </label>
        </li>
        {notes.map((note) => (
          <li key={note.id}>
            <label
              htmlFor={`quiz-note-${note.id}`}
              className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50"
            >
              <Checkbox
                id={`quiz-note-${note.id}`}
                checked={selected.has(note.id)}
                onCheckedChange={(checked) => toggle(note.id, checked === true)}
              />
              <span className="min-w-0 flex-1 truncate text-sm">
                {note.title || "Untitled"}
              </span>
              {note.subPath ? (
                <span className="max-w-[40%] shrink-0 truncate text-xs text-muted-foreground">
                  {note.subPath.replaceAll("::", " / ")}
                </span>
              ) : null}
            </label>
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
            ? "Too much material, clear some notes"
            : `${Math.round(share * 100)}% of the limit`}
        </p>
      </div>
    </fieldset>
  );
}

export function selectedMaterialChars(
  notes: readonly QuizSourceNote[],
  selected: ReadonlySet<string>,
): number {
  return notes.reduce(
    (total, note) => total + (selected.has(note.id) ? note.chars : 0),
    0,
  );
}
