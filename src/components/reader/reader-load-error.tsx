"use client";

import type { ReaderChrome } from "@/components/reader/reader-chrome";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Why a file couldn't be shown, clear of the floating controls, with a retry
 * when trying again could help.
 *
 * @example <ReaderLoadError chrome={chrome} message="Couldn't load this PDF." onRetry={retry} className="flex-1" />
 */
export function ReaderLoadError({
  chrome,
  message,
  onRetry,
  className,
}: Readonly<{
  chrome: ReaderChrome;
  message: string;
  onRetry?: () => void;
  className?: string;
}>) {
  return (
    <div
      role="alert"
      style={{
        marginTop: chrome.insets.top,
        marginBottom: chrome.insets.bottom,
      }}
      className={cn(
        "flex min-h-0 flex-col items-center justify-center gap-2 border border-dashed border-muted-foreground/45 bg-muted/20 p-6 text-center text-sm text-muted-foreground sm:rounded-md",
        className,
      )}
    >
      {message}
      {onRetry ? (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
