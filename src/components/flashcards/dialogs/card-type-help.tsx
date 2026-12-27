import { QuestionIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import type { FlashcardType } from "@/features/flashcards/card-type";

const HELP: Record<FlashcardType, { title: string; steps: ReactNode[] }> = {
  basic: {
    title: "How basic cards work",
    steps: [
      "Write a question on the front and its answer on the back.",
      "Ask one thing per card. Short answers are easier to recall and to grade.",
    ],
  },
  cloze: {
    title: "How cloze cards work",
    steps: [
      <>
        Put braces around what you want to recall:{" "}
        <Typed>{"The capital of France is {{Paris}}"}</Typed>
      </>,
      <>
        Or select words and type <Typed>{"{{"}</Typed> over them.
      </>,
      "Each blank is its own question. They come up on different days, so one doesn't give away the next.",
      <>
        To ask blanks together, give them the same number:{" "}
        <Typed>{"{{c1::yin}} and {{c1::yang}}"}</Typed>
      </>,
    ],
  },
  image_occlusion: {
    title: "How image occlusion works",
    steps: [
      "Add a picture, then drag over a label to cover it. Each covered area is its own question.",
      "Drag an area to move it, or its edges and corners to resize it.",
      "Hold Shift and press several areas to ask them together.",
      "Zoom in with Ctrl and the mouse wheel, or by pinching.",
    ],
  },
};

/**
 * A small "?" that explains how to write a card of the chosen type.
 *
 * @example <CardTypeHelp type="cloze" />
 */
export function CardTypeHelp({ type }: Readonly<{ type: FlashcardType }>) {
  const { title, steps } = HELP[type];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:text-foreground"
          aria-label={title}
          title={title}
        >
          <QuestionIcon aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={title}
        className="w-88 max-w-[calc(100vw-2rem)] p-4"
      >
        <h3 className="mb-2 text-sm font-semibold">{title}</h3>
        <ul className="flex list-disc flex-col gap-2 pl-4 text-sm text-pretty marker:text-muted-foreground">
          {steps.map((step, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of steps.
            <li key={index}>{step}</li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function Typed({ children }: Readonly<{ children: string }>) {
  return (
    <code className="rounded-sm bg-muted px-1 py-0.5 text-xs whitespace-nowrap">
      {children}
    </code>
  );
}
