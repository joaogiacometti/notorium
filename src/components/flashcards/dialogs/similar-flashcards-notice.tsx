"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { type FieldPath, type UseFormReturn, useWatch } from "react-hook-form";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { hasSubstantiveFrontForSimilarity } from "@/features/flashcards/similarity";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import { formatFolderPath } from "@/features/folders/paths";
import { similarFlashcardsQuery } from "@/lib/client-cache/queries";
import { documentText } from "@/lib/editor/document";
import { getFlashcardDetailHref } from "@/lib/navigation/detail-page-back-link";
import { useFlashcardListContext } from "@/lib/navigation/use-flashcard-list-context";
import { useDebouncedValue } from "@/lib/react/use-debounced-value";

const DEBOUNCE_MS = 600;

/**
 * A non-blocking hint in the create form's footer, where it stays in view
 * while the front is written: how many existing cards have a front like this
 * one, opening the list.
 *
 * @example
 * <SimilarFlashcardsNotice form={form} exclude={[rewrittenCardId]} />
 */
export function SimilarFlashcardsNotice<TValues extends FlashcardFormValues>({
  form,
  exclude,
}: Readonly<{
  form: UseFormReturn<TValues>;
  /** Cards the new one replaces: similar by design, so not worth a hint. */
  exclude?: readonly string[];
}>) {
  const front = useWatch({
    control: form.control,
    name: "front" as FieldPath<TValues>,
  }) as FlashcardFormValues["front"];
  const frontText = useDebouncedValue(documentText(front).trim(), DEBOUNCE_MS);
  return <SimilarFlashcardsHint frontText={frontText} exclude={exclude} />;
}

/**
 * How many existing cards have a front like `frontText`, opening the list;
 * nothing when there are none. Links open in a new tab to keep the draft.
 *
 * @example
 * <SimilarFlashcardsHint frontText={documentText(draft.front).trim()} />
 */
export function SimilarFlashcardsHint({
  frontText,
  exclude = [],
  size,
}: Readonly<{
  frontText: string;
  /** Cards the new one replaces: similar by design, so not worth a hint. */
  exclude?: readonly string[];
  /** `xs` inside a list row, beside other row actions. */
  size?: "xs";
}>) {
  const listContext = useFlashcardListContext();
  const enabled = hasSubstantiveFrontForSimilarity(frontText);
  const query = useQuery({ ...similarFlashcardsQuery(frontText), enabled });

  if (!enabled) return null;
  if (query.isError) {
    return (
      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        Couldn't check for similar cards.
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto p-0 text-xs"
          onClick={() => void query.refetch()}
        >
          Retry
        </Button>
      </p>
    );
  }
  const similar = (query.data ?? []).filter(
    (card) => !exclude.includes(card.id),
  );
  if (similar.length === 0) return null;
  const count =
    similar.length === 1 ? "1 similar card" : `${similar.length} similar cards`;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size={size}
          className="text-muted-foreground hover:text-foreground motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
        >
          <CONCEPT_ICONS.flashcards className="size-4" aria-hidden="true" />
          {count}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        aria-label="Similar flashcards"
        className="flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-1 p-2"
      >
        <p className="px-2 pt-1 text-xs text-muted-foreground">
          {similar.length === 1
            ? "A similar card already exists"
            : "Similar cards already exist"}
        </p>
        <ul className="flex flex-col">
          {similar.map((card) => (
            <li key={card.id}>
              <a
                href={getFlashcardDetailHref(card.id, listContext)}
                target="_blank"
                rel="noreferrer"
                title={card.frontText}
                aria-label={`${card.frontText}, in ${formatFolderPath(card.folderPath)} (opens in a new tab)`}
                className="group flex min-h-8 min-w-0 items-center gap-3 rounded-md px-2 text-xs transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1 truncate text-foreground/85 group-hover:text-foreground">
                  {card.frontText}
                </span>
                <span className="max-w-[40%] shrink-0 truncate text-muted-foreground">
                  {formatFolderPath(card.folderPath)}
                </span>
                <ExternalLink
                  className="size-3 shrink-0 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </a>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
