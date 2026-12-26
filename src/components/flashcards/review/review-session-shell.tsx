"use client";

import { XIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { ReviewSessionFrame } from "@/components/flashcards/review/review-session-frame";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

interface ReviewSessionShellProps {
  progress: number;
  headerText: string;
  exitLabel: string;
  exiting?: boolean;
  onExit: () => void;
  actions?: ReactNode;
  feedback?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  editing?: boolean;
  cardOverlay?: ReactNode;
  scratchpad?: ReactNode;
}

/**
 * Provides the review session page layout.
 *
 * @example
 * <ReviewSessionShell progress={0.5} headerText="1 due" exitLabel="Exit" onExit={onExit} footer={buttons}>...</ReviewSessionShell>
 */
export function ReviewSessionShell({
  progress,
  headerText,
  exitLabel,
  exiting = false,
  onExit,
  actions,
  feedback,
  children,
  footer,
  editing,
  cardOverlay,
  scratchpad,
}: Readonly<ReviewSessionShellProps>) {
  return (
    <ReviewSessionFrame
      headerStart={
        <>
          <h1 className="sr-only items-center gap-2 font-bold sm:not-sr-only sm:mr-3 sm:flex">
            <CONCEPT_ICONS.review aria-hidden className="size-5 text-primary" />
            Review
          </h1>
          <span className="truncate rounded-md bg-secondary px-2.5 py-1 text-sm font-semibold text-secondary-foreground tabular-nums">
            {headerText}
          </span>
          {feedback}
        </>
      }
      headerActions={
        <>
          <AssistantLauncherButton />
          {actions}
          <Button
            variant="ghost"
            size="icon"
            aria-label={exitLabel}
            aria-busy={exiting || undefined}
            disabled={exiting}
            onClick={onExit}
          >
            {exiting ? (
              <Spinner className="size-4" />
            ) : (
              <XIcon aria-hidden weight="bold" className="size-4" />
            )}
          </Button>
        </>
      }
      progress={progress}
      footer={footer}
      editing={editing}
      cardOverlay={cardOverlay}
      scratchpad={scratchpad}
    >
      {children}
    </ReviewSessionFrame>
  );
}
