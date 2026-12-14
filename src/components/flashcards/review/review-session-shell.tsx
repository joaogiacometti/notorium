"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { AssistantLauncherButton } from "@/components/assistant/assistant-launcher-button";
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
    <div className="flex h-svh flex-col overflow-hidden bg-background">
      <SessionHeader
        headerText={headerText}
        exitLabel={exitLabel}
        onExit={onExit}
        actions={actions}
      />
      <progress
        className="h-0.5 w-full shrink-0 appearance-none bg-border [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-primary"
        value={Math.round(progress * 100)}
        max={100}
        aria-label="Review progress"
      />

      {/* Phones pin the footer to the bottom, in thumb reach. Wider screens
          center card and footer as one group so the eye doesn't travel
          between them; a long card still keeps the footer stuck in view. */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:justify-center-safe">
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-4 sm:flex-none sm:px-6 sm:py-6">
          {children}
        </div>
        <div className="sticky bottom-0 shrink-0 border-t bg-background/95 py-3 sm:border-t-0 sm:pt-0 sm:pb-6">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6">{footer}</div>
        </div>
      </div>
    </div>
  );
}

interface SessionHeaderProps {
  headerText: string;
  exitLabel: string;
  onExit: () => void;
  actions?: ReactNode;
}

function SessionHeader({
  headerText,
  exitLabel,
  onExit,
  actions,
}: Readonly<SessionHeaderProps>) {
  return (
    <div className="flex items-center gap-2 px-4 py-2 sm:px-6">
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
        {headerText}
      </span>
      <div className="flex shrink-0 items-center gap-1">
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
      </div>
    </div>
  );
}
