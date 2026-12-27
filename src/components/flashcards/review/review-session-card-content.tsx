"use client";

import {
  ClockIcon,
  FolderIcon,
  LightbulbIcon,
} from "@phosphor-icons/react/ssr";
import {
  type ComponentProps,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { buildReviewContext } from "@/components/assistant/study-context-content";
import { useStudyContext } from "@/components/assistant/use-study-context";
import {
  OcclusionQuestion,
  OtherAreasToggle,
} from "@/components/flashcards/occlusion/occlusion-question";
import { SpeakFrontButton } from "@/components/flashcards/review/speak-front-button";
import type { FrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { CardMarkNote } from "@/components/flashcards/shared/card-mark-note";
import { FlashcardFace } from "@/components/flashcards/shared/flashcard-face";
import { LazyTiptapRenderer as TiptapRenderer } from "@/components/shared/lazy-tiptap-renderer";
import { reviewCardKey } from "@/features/flashcard-review/state";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import { questionFront } from "@/features/flashcards/parts";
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
  return (
    <ReviewSessionCardAttempt key={reviewCardKey(props.card)} {...props} />
  );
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
  const [showsOtherAreas, setShowsOtherAreas] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  // A cloze or a picture answers in place, so only a basic card has a back.
  const backShown = revealed && card.type === "basic";
  // Anki's answer scrolling: a new card starts at its top, and revealing a long
  // card brings the start of the Back to the top instead of leaving it below
  // the fold. Cards that fit the session area do not scroll at all.
  useEffect(() => {
    if (!revealed) cardRef.current?.scrollIntoView?.({ block: "start" });
  }, [revealed]);
  useAnswerScrollAnchor(answerRef, backShown);
  return (
    <div
      ref={cardRef}
      className="review-card-arrival flex flex-col sm:min-h-full"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-3 empty:hidden sm:px-6 sm:py-4">
        {folderLabel ? (
          <div className="flex min-w-0 flex-1 basis-24 items-center gap-2 text-sm font-medium text-primary">
            <FolderIcon aria-hidden className="size-4.5 shrink-0" />
            <p className="truncate" title={folderLabel}>
              {folderLabel}
            </p>
          </div>
        ) : null}
        {card.studyLaterAt ? (
          <CardMarkNote icon={ClockIcon} label="Study later" />
        ) : null}
      </div>
      <div className="flex min-h-48 flex-auto flex-col sm:min-h-72">
        <CardFace
          type={card.type}
          side="front"
          action={
            card.occlusion && revealed ? (
              <OtherAreasToggle
                occlusion={card.occlusion}
                shown={showsOtherAreas}
                onChange={setShowsOtherAreas}
              />
            ) : frontSpeech.status !== "off" ? (
              <SpeakFrontButton speech={frontSpeech} />
            ) : null
          }
        >
          {card.occlusion ? (
            <OcclusionQuestion
              occlusion={card.occlusion}
              part={card.part}
              revealed={revealed}
              showOthers={showsOtherAreas}
            />
          ) : (
            <TiptapRenderer
              content={questionFront(card, card.part, revealed)}
              className={cn(
                reviewRichTextClassName,
                "text-xl leading-relaxed font-medium sm:text-2xl",
              )}
            />
          )}
        </CardFace>
        {backShown ? (
          <div
            ref={answerRef}
            className={cn("flex flex-auto flex-col", answerEnterClassName)}
          >
            <CardFace type={card.type} side="back">
              <TiptapRenderer
                content={card.back}
                className={cn(
                  reviewRichTextClassName,
                  "text-lg leading-relaxed sm:text-xl",
                )}
              />
            </CardFace>
          </div>
        ) : null}
      </div>
      {revealed && assistedRecall ? <AssistedRecallNote /> : null}
    </div>
  );
}

// Recall prompted by a hint is weaker than unaided recall, so grading it Good
// would schedule the card too far out. Advice only; the user still decides.
function AssistedRecallNote() {
  return (
    <p className="flex items-center gap-2 px-4 py-3 sm:px-6 text-sm text-muted-foreground">
      <LightbulbIcon aria-hidden className="size-4.5 shrink-0" />
      You asked the assistant before revealing. If it helped you recall, grade
      Hard or Again.
    </p>
  );
}

// No scroller of its own: the session's card area is the one scroll region.
function CardFace(props: Readonly<ComponentProps<typeof FlashcardFace>>) {
  return (
    <FlashcardFace
      {...props}
      className="flex-auto justify-center gap-3 max-sm:py-6"
    />
  );
}

// The renderer fills the Back asynchronously, so a single scroll on reveal
// lands while the answer is still short. Re-anchor whenever it resizes until it
// settles, and never fight a scroll the user starts.
const ANSWER_SETTLE_MS = 1000;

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

    const listeners = new AbortController();
    const timer = window.setTimeout(stop, ANSWER_SETTLE_MS);
    function stop() {
      observer.disconnect();
      listeners.abort();
      window.clearTimeout(timer);
    }

    const options = { passive: true, signal: listeners.signal };
    window.addEventListener("wheel", stop, options);
    window.addEventListener("touchstart", stop, options);
    // The reveal key has already passed window capture when the document shortcut runs.
    window.addEventListener("keydown", stop, { ...options, capture: true });
    return stop;
  }, [answerRef, revealed]);
}
