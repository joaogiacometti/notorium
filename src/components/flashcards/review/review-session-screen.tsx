"use client";

import { Eye, Loader2, MoreVertical, Undo2 } from "lucide-react";
import { ReviewCardEditor } from "@/components/flashcards/review/review-card-editor";
import {
  RatingFeedback,
  ReviewGradeButtons,
  ReviewGradeStamps,
} from "@/components/flashcards/review/review-grade-buttons";
import { ReviewSessionCardContent } from "@/components/flashcards/review/review-session-card-content";
import { ReviewSessionShell } from "@/components/flashcards/review/review-session-shell";
import type { FrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { copyFlashcardsWithToast } from "@/components/flashcards/shared/copy-flashcards-with-toast";
import { FlashcardActionMenuItems } from "@/components/flashcards/shared/flashcard-action-menu-items";
import {
  gradeIcons,
  gradeTones,
} from "@/components/flashcards/shared/grade-tones";
import { AsyncButtonContent } from "@/components/shared/async-button-content";
import { Noto } from "@/components/shared/noto";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd } from "@/components/ui/kbd";
import type { FlashcardReviewState } from "@/features/flashcard-review/types";
import {
  gradeLabels,
  type ReviewGrade,
  reviewGradeValues,
} from "@/features/flashcards/fsrs";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { formatFolderPath } from "@/features/folders/paths";
import type { FolderEntity, FolderOption } from "@/features/folders/types";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn, isFolderOption } from "@/lib/utils";

type ReviewCard = FlashcardReviewState["cards"][number];

interface ReviewSessionScreenProps {
  currentCard: ReviewCard | null;
  headerText: string;
  folders: Array<FolderEntity | FolderOption>;
  progress: number;
  revealed: boolean;
  frontSpeech: FrontSpeech;
  isPending: boolean;
  exiting?: boolean;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
  canUndoReview: boolean;
  savedReviews: number;
  recoveredCards: number;
  /** Saved reviews per grade this session, once no card is left. */
  gradeCounts?: Record<ReviewGrade, number>;
  lastRating?: { id: string; grade: ReviewGrade } | null;
  onRetry?: () => void;
  saving: boolean;
  isLoadingMoreCards?: boolean;
  onUndoReview: () => void;
  onExit: () => void;
  onEditFlashcard: () => void;
  onResetFlashcard: () => void;
  onDeleteFlashcard: () => void;
  onToggleStudyLater: () => void;
  onArchiveFlashcard: () => void;
  /** The current card is open in the inline editor instead of being reviewed. */
  editing: boolean;
  onStopEditing: () => void;
  onFlashcardUpdated: (flashcard: FlashcardEntity) => void | Promise<void>;
}

/**
 * Routes the review session page to its empty or active card presentation.
 *
 * @example
 * <ReviewSessionScreen currentCard={card} headerText="3 left" folders={folders} progress={0} revealed={false} isPending={false} onReveal={showBack} onGrade={gradeCard} onExit={exit} />
 */
export function ReviewSessionScreen(props: Readonly<ReviewSessionScreenProps>) {
  if (!props.currentCard) {
    return (
      <ReviewSessionEmptyState
        savedReviews={props.savedReviews}
        recoveredCards={props.recoveredCards}
        gradeCounts={props.gradeCounts}
        onRetry={props.onRetry}
        saving={props.saving}
        isLoadingMoreCards={props.isLoadingMoreCards ?? false}
        isPending={props.isPending}
        exiting={props.exiting ?? false}
        canUndoReview={props.canUndoReview}
        onUndoReview={props.onUndoReview}
        onExit={props.onExit}
      />
    );
  }

  return <ActiveSessionScreen {...props} currentCard={props.currentCard} />;
}

interface SessionScreenProps extends ReviewSessionScreenProps {
  currentCard: ReviewCard;
}

function ActiveSessionScreen(props: Readonly<SessionScreenProps>) {
  const { currentCard, folders } = props;
  const exiting = props.exiting ?? false;
  const shellProps = {
    progress: props.progress,
    headerText: props.headerText,
    exitLabel: "Exit review",
    exiting,
    onExit: props.onExit,
  };

  if (props.editing) {
    return (
      <ReviewCardEditor
        key={currentCard.id}
        card={currentCard}
        onSaved={props.onFlashcardUpdated}
        onClose={props.onStopEditing}
        renderSession={(content, footer) => (
          <ReviewSessionShell {...shellProps} editing footer={footer}>
            {content}
          </ReviewSessionShell>
        )}
      />
    );
  }

  return (
    <ReviewSessionShell
      {...shellProps}
      feedback={
        props.lastRating && !props.revealed ? (
          <RatingFeedback
            key={props.lastRating.id}
            grade={props.lastRating.grade}
          />
        ) : null
      }
      actions={
        <SessionCardActions
          isPending={props.isPending}
          disabled={exiting}
          canUndoReview={props.canUndoReview}
          onUndoReview={props.onUndoReview}
          onCopyFlashcard={() => copyReviewCard(currentCard, folders)}
          studyLaterMarked={currentCard.studyLaterAt !== null}
          onToggleStudyLater={props.onToggleStudyLater}
          onArchiveFlashcard={props.onArchiveFlashcard}
          onEditFlashcard={props.onEditFlashcard}
          onResetFlashcard={props.onResetFlashcard}
          onDeleteFlashcard={props.onDeleteFlashcard}
        />
      }
      footer={getSessionFooter({
        revealed: props.revealed,
        isPending: props.isPending || exiting,
        onReveal: props.onReveal,
        onGrade: props.onGrade,
      })}
      cardOverlay={props.revealed ? <ReviewGradeStamps /> : null}
    >
      <ReviewSessionCardContent
        key={props.lastRating?.id}
        card={currentCard}
        folderLabel={formatFolderPath(getFolderLabel(currentCard, folders))}
        revealed={props.revealed}
        frontSpeech={props.frontSpeech}
      />
    </ReviewSessionShell>
  );
}

interface SessionCardActionsProps {
  isPending: boolean;
  disabled?: boolean;
  canUndoReview: boolean;
  studyLaterMarked: boolean;
  onUndoReview: () => void;
  onToggleStudyLater: () => void;
  onArchiveFlashcard: () => void;
  onCopyFlashcard: () => void;
  onEditFlashcard: () => void;
  onResetFlashcard: () => void;
  onDeleteFlashcard: () => void;
}

function SessionCardActions({
  isPending,
  disabled = false,
  canUndoReview,
  studyLaterMarked,
  onUndoReview,
  onToggleStudyLater,
  onArchiveFlashcard,
  onCopyFlashcard,
  onEditFlashcard,
  onResetFlashcard,
  onDeleteFlashcard,
}: Readonly<SessionCardActionsProps>) {
  if (isPending) {
    return <SessionCardActionsPendingButton />;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open review actions"
          disabled={disabled}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {canUndoReview ? (
          <>
            <DropdownMenuItem onClick={onUndoReview}>
              <Undo2 className="size-4" />
              Undo last review
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        ) : null}
        <FlashcardActionMenuItems
          onEdit={onEditFlashcard}
          onCopy={onCopyFlashcard}
          studyLaterMarked={studyLaterMarked}
          onToggleStudyLater={onToggleStudyLater}
          onToggleArchived={onArchiveFlashcard}
          onReset={onResetFlashcard}
          onDelete={onDeleteFlashcard}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SessionCardActionsPendingButton() {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Review action in progress"
      aria-busy="true"
      disabled
    >
      <Loader2 aria-hidden="true" className="size-4 motion-safe:animate-spin" />
    </Button>
  );
}

interface SessionFooterParams {
  revealed: boolean;
  isPending: boolean;
  onReveal: () => void;
  onGrade: (grade: ReviewGrade) => void;
}

function getSessionFooter({
  revealed,
  isPending,
  onReveal,
  onGrade,
}: Readonly<SessionFooterParams>) {
  if (!revealed) {
    return (
      <Button
        size="lg"
        className="h-16 w-full text-base @lg:h-14"
        disabled={isPending}
        onClick={onReveal}
        aria-keyshortcuts="Enter Space"
      >
        <Eye aria-hidden className="size-5" />
        Show answer
        <Kbd
          aria-hidden
          className="ml-1 hidden h-5 rounded-sm border-none bg-primary-foreground/15 font-sans font-medium text-primary-foreground @lg:inline-flex"
        >
          Space
        </Kbd>
      </Button>
    );
  }

  return <ReviewGradeButtons isPending={isPending} onGrade={onGrade} />;
}

interface ReviewSessionEmptyStateProps {
  savedReviews: number;
  recoveredCards: number;
  gradeCounts?: Record<ReviewGrade, number>;
  onRetry?: () => void;
  saving: boolean;
  isLoadingMoreCards: boolean;
  isPending: boolean;
  exiting: boolean;
  canUndoReview: boolean;
  onUndoReview: () => void;
  onExit: () => void;
}

function ReviewSessionEmptyState({
  savedReviews,
  recoveredCards,
  gradeCounts,
  onRetry,
  saving,
  isLoadingMoreCards,
  isPending,
  exiting,
  canUndoReview,
  onUndoReview,
  onExit,
}: Readonly<ReviewSessionEmptyStateProps>) {
  return (
    <div className="relative flex min-h-svh flex-col bg-background">
      {canUndoReview ? (
        <Button
          variant="ghost"
          className="absolute top-3 right-4 text-muted-foreground"
          disabled={isPending || exiting}
          onClick={onUndoReview}
        >
          <Undo2 aria-hidden className="size-4" />
          Undo last review
        </Button>
      ) : null}
      {isLoadingMoreCards || saving ? (
        <div
          role="status"
          className="flex flex-1 flex-col items-center justify-center gap-8 px-6 text-center"
        >
          <Loader2
            aria-hidden="true"
            className="size-6 text-muted-foreground motion-safe:animate-spin"
          />
          <span className="sr-only">
            {isLoadingMoreCards ? "Loading more cards" : "Saving your progress"}
          </span>
          <Button
            variant="outline"
            disabled={exiting}
            aria-busy={exiting || undefined}
            onClick={onExit}
          >
            <AsyncButtonContent pending={exiting} idleLabel="Exit review" />
          </Button>
        </div>
      ) : onRetry ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-2xl font-bold">Review paused</h1>
          <p role="alert" className="max-w-sm text-muted-foreground">
            We couldn’t load more cards. Check your connection and try again.
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={onExit}>
              Exit review
            </Button>
            <Button onClick={onRetry}>Retry</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <Noto
            celebrate={savedReviews > 0}
            className="mb-4 w-56 max-w-full motion-safe:animate-in motion-safe:zoom-in-95 motion-safe:duration-200"
          />
          <h1 className="mb-2 text-3xl font-extrabold tracking-tight">
            All caught up
          </h1>
          <p role="status" className="mb-6 max-w-sm text-muted-foreground">
            {savedReviews > 0 ? (
              <>
                <span className="block font-semibold text-foreground">
                  {savedReviews} {savedReviews === 1 ? "review" : "reviews"}{" "}
                  saved.
                </span>
                {recoveredCards
                  ? `You recalled ${recoveredCards} tricky ${recoveredCards === 1 ? "card" : "cards"} on a later try.`
                  : null}
              </>
            ) : (
              "No cards are due here right now."
            )}
          </p>
          {savedReviews > 0 && gradeCounts ? (
            <GradeTally counts={gradeCounts} />
          ) : null}
          <Button size="lg" onClick={onExit}>
            Exit review
          </Button>
        </div>
      )}
    </div>
  );
}

/** The session's ratings at a glance, in the grade buttons' icons and tones. */
function GradeTally({
  counts,
}: Readonly<{ counts: Record<ReviewGrade, number> }>) {
  return (
    <ul
      aria-label="Your ratings"
      className="mb-8 flex flex-wrap justify-center gap-2"
    >
      {reviewGradeValues.map((grade, index) => {
        const Icon = gradeIcons[grade];
        const count = counts[grade];
        return (
          <li
            key={grade}
            style={{ animationDelay: `${120 + index * 70}ms` }}
            className={cn(
              "flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm tabular-nums motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-both",
              !count && "opacity-50",
            )}
          >
            <Icon
              aria-hidden
              className={cn(
                "size-4",
                getStatusToneClasses(gradeTones[grade]).text,
              )}
            />
            <span className="font-semibold">{count}</span>
            <span className="text-muted-foreground">{gradeLabels[grade]}</span>
          </li>
        );
      })}
    </ul>
  );
}

function copyReviewCard(
  currentCard: ReviewCard,
  folders: Array<FolderEntity | FolderOption>,
): void {
  void copyFlashcardsWithToast([
    {
      front: currentCard.front,
      back: currentCard.back,
      folderPath: getFolderLabel(currentCard, folders),
    },
  ]);
}

function getFolderLabel(
  currentCard: ReviewCard,
  folders: Array<FolderEntity | FolderOption>,
) {
  if (currentCard.folderPath) {
    return currentCard.folderPath;
  }

  const currentFolder = folders?.find(
    (folder) => folder.id === currentCard.folderId,
  );

  if (!currentFolder) {
    return "";
  }

  return isFolderOption(currentFolder)
    ? currentFolder.path
    : currentFolder.name;
}
