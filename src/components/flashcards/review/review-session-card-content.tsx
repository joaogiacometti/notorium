"use client";

import { Clock, Folder, Lightbulb } from "lucide-react";
import { type ReactNode, type RefObject, useEffect, useRef } from "react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { buildReviewContext } from "@/components/assistant/study-context-content";
import { useStudyContext } from "@/components/assistant/use-study-context";
import { SpeakFrontButton } from "@/components/flashcards/review/speak-front-button";
import type { FrontSpeech } from "@/components/flashcards/review/use-front-speech";
import {
  FlashcardFace,
  type FlashcardSide,
} from "@/components/flashcards/shared/flashcard-face";
import { FlashcardSourceReference } from "@/components/flashcards/shared/flashcard-source-reference";
import { LazyTiptapRenderer as TiptapRenderer } from "@/components/shared/lazy-tiptap-renderer";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import type { RichTextDocument } from "@/lib/editor/document";
import { cn } from "@/lib/utils";

type ReviewCard = FlashcardReviewState["cards"][number];

interface ReviewSessionCardContentProps {
  card: ReviewCard;
  folderLabel: string;
  revealed: boolean;
  frontSpeech: FrontSpeech;
}

// Tiptap allows horizontal scrolling for wide tables, which also makes
// overflow-y auto by default. Let each face grow to its full content height
// so a list never captures vertical scrolling inside the session scroller.
const reviewRichTextClassName =
  "min-w-0 max-w-full shrink-0 overflow-y-hidden wrap-break-word hyphens-auto";

const answerEnterClassName =
  "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-200";

/**
 * Renders the active flashcard content for the review session.
 *
 * @example
 * <ReviewSessionCardContent card={card} folderLabel="Biology" revealed />
 */
export function ReviewSessionCardContent(
  props: Readonly<ReviewSessionCardContentProps>,
) {
  return <ReviewSessionCardAttempt key={props.card.id} {...props} />;
}

function ReviewSessionCardAttempt({
  card,
  folderLabel,
  revealed,
  frontSpeech,
}: Readonly<ReviewSessionCardContentProps>) {
  const context = buildReviewContext(card, folderLabel, revealed);
  useStudyContext(context);
  const workspace = useAssistantWorkspace();
  const clearAssistedRecall = workspace?.clearAssistedRecall;
  const assistedRecall = workspace?.assistedRecallFront === context.front;
  useEffect(() => {
    if (!revealed) clearAssistedRecall?.();
  }, [revealed, clearAssistedRecall]);
  const cardRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  // Anki's answer scrolling: a new card starts at its top, and revealing a long
  // card brings the start of the Back to the top instead of leaving it below
  // the fold. Cards that fit the session area do not scroll at all.
  useEffect(() => {
    if (!revealed) cardRef.current?.scrollIntoView?.({ block: "start" });
  }, [revealed]);
  useAnswerScrollAnchor(answerRef, revealed);
  return (
    <div
      ref={cardRef}
      className="review-card-arrival flex flex-col sm:min-h-full"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 empty:hidden sm:px-6 sm:py-4">
        {folderLabel ? (
          <div className="flex min-w-0 flex-1 basis-24 items-center gap-2 text-sm font-medium text-primary">
            <Folder aria-hidden className="size-4 shrink-0" />
            <p className="truncate" title={folderLabel}>
              {folderLabel}
            </p>
          </div>
        ) : null}
        {card.studyLaterAt ? <StudyLaterLabel /> : null}
        {/* Hidden until reveal: the source title can give the answer away. */}
        {revealed ? (
          <FlashcardSourceReference
            source={card.source}
            newTab
            className="ml-auto min-h-6 sm:max-w-[50%]"
          />
        ) : null}
      </div>
      <div className="flex min-h-48 flex-auto flex-col sm:min-h-72">
        <CardFace
          side="front"
          content={card.front}
          action={
            frontSpeech.status !== "off" ? (
              <SpeakFrontButton speech={frontSpeech} />
            ) : null
          }
        />
        {revealed ? (
          <div
            ref={answerRef}
            className={cn("flex flex-auto flex-col", answerEnterClassName)}
          >
            <CardFace side="back" content={card.back} />
          </div>
        ) : null}
      </div>
      {revealed && assistedRecall ? <AssistedRecallNote /> : null}
    </div>
  );
}

function StudyLaterLabel() {
  return (
    <p className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      <Clock className="size-3.5" />
      Study later
    </p>
  );
}

// Recall prompted by a hint is weaker than unaided recall, so grading it Good
// would schedule the card too far out. Advice only; the user still decides.
function AssistedRecallNote() {
  return (
    <p className="flex items-center gap-2 px-4 py-3 sm:px-6 text-sm text-muted-foreground">
      <Lightbulb className="size-4 shrink-0" />
      You asked the assistant before revealing. If it helped you recall, grade
      Hard or Again.
    </p>
  );
}

interface CardFaceProps {
  side: FlashcardSide;
  content: RichTextDocument;
  action?: ReactNode;
}

function CardFace({ side, content, action }: Readonly<CardFaceProps>) {
  return (
    // No scroller of its own: the session's card area is the one scroll region.
    <FlashcardFace
      side={side}
      action={action}
      className="flex-auto justify-center gap-3 max-sm:py-6"
    >
      <TiptapRenderer
        content={content}
        className={cn(
          reviewRichTextClassName,
          "leading-relaxed",
          side === "front"
            ? "text-xl font-medium sm:text-2xl"
            : "text-lg sm:text-xl",
        )}
      />
    </FlashcardFace>
  );
}

// The renderer fills the Back asynchronously, so a single scroll on reveal
// lands while the answer is still short. Re-anchor whenever it resizes until it
// settles, and never fight a scroll the user starts.
const ANSWER_SETTLE_MS = 1000;
const userScrollEvents = ["wheel", "touchstart", "keydown"] as const;

function useAnswerScrollAnchor(
  answerRef: RefObject<HTMLDivElement | null>,
  revealed: boolean,
) {
  useEffect(() => {
    const answer = answerRef.current;
    if (!revealed || !answer) return;
    const anchor = () => answer.scrollIntoView?.({ block: "start" });
    anchor();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(anchor);
    observer.observe(answer);
    const stop = () => observer.disconnect();
    const timer = window.setTimeout(stop, ANSWER_SETTLE_MS);
    for (const type of userScrollEvents) {
      window.addEventListener(type, stop, { passive: true });
    }
    return () => {
      stop();
      window.clearTimeout(timer);
      for (const type of userScrollEvents) {
        window.removeEventListener(type, stop);
      }
    };
  }, [answerRef, revealed]);
}
