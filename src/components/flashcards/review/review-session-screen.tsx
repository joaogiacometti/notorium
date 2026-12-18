"use client";

import { Eye, Loader2, MoreVertical, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { ReviewCardEditor } from "@/components/flashcards/review/review-card-editor";
import {
  RatingFeedback,
  ReviewGradeButtons,
  ReviewGradeStamps,
} from "@/components/flashcards/review/review-grade-buttons";
import { ReviewScratchpadToggle } from "@/components/flashcards/review/review-scratchpad-toggle";
import { ReviewSessionCardContent } from "@/components/flashcards/review/review-session-card-content";
import { ReviewSessionEnd } from "@/components/flashcards/review/review-session-end";
import { ReviewSessionShell } from "@/components/flashcards/review/review-session-shell";
import type { FrontSpeech } from "@/components/flashcards/review/use-front-speech";
import { copyFlashcardsWithToast } from "@/components/flashcards/shared/copy-flashcards-with-toast";
import { FlashcardActionMenuItems } from "@/components/flashcards/shared/flashcard-action-menu-items";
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
import type { ReviewGrade } from "@/features/flashcards/fsrs";
import type { FlashcardEntity } from "@/features/flashcards/types";
import { formatFolderPath } from "@/features/folders/paths";
import type { FolderEntity, FolderOption } from "@/features/folders/types";
import { isFolderOption } from "@/lib/utils";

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
  /** Grades given this session. */
  reviewCount: number;
  recoveredCards: number;
  /** Reviews per grade this session, once no card is left. */
  gradeCounts?: Record<ReviewGrade, number>;
  lastRating?: { id: string; grade: ReviewGrade } | null;
  onRetry?: () => void;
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
  onToggleScratchpad: () => void;
  /** The scratchpad while open, reset per card; the editor and summary drop it. */
  scratchpad?: ReactNode;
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
      <ReviewSessionEnd
        reviewCount={props.reviewCount}
        recoveredCards={props.recoveredCards}
        gradeCounts={props.gradeCounts}
        onRetry={props.onRetry}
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
      scratchpad={props.scratchpad}
      actions={
        <>
          <ReviewScratchpadToggle
            open={props.scratchpad != null}
            disabled={exiting}
            onToggle={props.onToggleScratchpad}
          />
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
        </>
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
