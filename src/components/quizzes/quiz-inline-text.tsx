import { Fragment } from "react";
import { KatexHtml } from "@/components/shared/katex-html";
import {
  normalizeOverEscapedLatex,
  splitDollarMath,
} from "@/lib/math/dollar-math";

/**
 * Short quiz text, such as an answer option: plain text with `$...$` math.
 * Lighter than the rich-text renderer, which a list of options would mount
 * once per option.
 *
 * @example <QuizInlineText text="$x = 2$" />
 */
export function QuizInlineText({ text }: Readonly<{ text: string }>) {
  return (
    <span className="wrap-break-word">
      {splitDollarMath(normalizeOverEscapedLatex(text)).map((segment, index) =>
        segment.kind === "math" ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are derived from the text and never reorder.
          <KatexHtml key={index} latex={segment.latex} display={false} />
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are derived from the text and never reorder.
          <Fragment key={index}>{segment.text}</Fragment>
        ),
      )}
    </span>
  );
}

/**
 * Why a chosen wrong option is wrong, under that option's text.
 *
 * @example <QuizOptionMistake text="Adds the rates instead of multiplying." />
 */
export function QuizOptionMistake({ text }: Readonly<{ text: string }>) {
  return (
    <span className="mt-1 block text-xs leading-relaxed text-muted-foreground sm:text-[13px]">
      <QuizInlineText text={text} />
    </span>
  );
}
