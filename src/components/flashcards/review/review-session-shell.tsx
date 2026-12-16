"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { ReviewSessionFrame } from "@/components/flashcards/review/review-session-frame";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";

interface ReviewSessionShellProps {
  progress: number;
  headerText: string;
  exitLabel: string;
  onExit: () => void;
  actions?: ReactNode;
  feedback?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
  editing?: boolean;
  cardOverlay?: ReactNode;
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
  onExit,
  actions,
  feedback,
  children,
  footer,
  editing,
  cardOverlay,
}: Readonly<ReviewSessionShellProps>) {
  return (
    <ReviewSessionFrame
      headerStart={
        <>
          <h1 className="sr-only items-center gap-2 font-bold sm:not-sr-only sm:mr-3 sm:flex">
            <CONCEPT_ICONS.review className="size-5 text-primary" />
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
            onClick={onExit}
          >
            <X className="size-4" />
          </Button>
        </>
      }
      progress={progress}
      footer={footer}
      editing={editing}
      cardOverlay={cardOverlay}
    >
      {children}
    </ReviewSessionFrame>
  );
}
