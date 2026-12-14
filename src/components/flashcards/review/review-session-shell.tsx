"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
import { ReviewSessionFrame } from "@/components/flashcards/review/review-session-frame";
import { Button } from "@/components/ui/button";

interface ReviewSessionShellProps {
  progress: number;
  headerText: string;
  exitLabel: string;
  onExit: () => void;
  actions?: ReactNode;
  children: ReactNode;
  footer: ReactNode;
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
  children,
  footer,
}: Readonly<ReviewSessionShellProps>) {
  return (
    <ReviewSessionFrame
      headerStart={
        <span className="truncate text-sm text-muted-foreground">
          {headerText}
        </span>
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
    >
      {children}
    </ReviewSessionFrame>
  );
}
