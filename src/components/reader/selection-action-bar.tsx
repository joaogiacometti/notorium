"use client";

import {
  ArrowClockwiseIcon,
  LightbulbIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { useQuery } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import { CONCEPT_ICONS } from "@/components/shared/concept-icons";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverPortal,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import type { ExplanationSelection } from "@/features/assistant/selection-explanation-contract";
import { readAssistantErrorMessage } from "@/lib/ai/chat-error";
import { selectionExplanationQuery } from "@/lib/client-cache/selection-explanation";
import { LIMITS } from "@/lib/config/limits";
import { closestFromTarget } from "@/lib/shortcuts/event-target";
import { getStatusToneClasses } from "@/lib/ui/status-tones";
import { cn } from "@/lib/utils";

/** Selected reader text once it settles, with where it sits on screen. */
export interface SettledSelection extends ExplanationSelection {
  /** In the top window's viewport, even when the text is inside a frame. */
  rect: DOMRect;
}

/**
 * Marks reader UI that must not dismiss the selection it acts on.
 * @example isInsideSelectionActions(event.target);
 */
export function isInsideSelectionActions(target: EventTarget | null): boolean {
  return closestFromTarget(target, "[data-selection-actions]") !== null;
}

/**
 * What the user can do with selected reader text: get a quick explanation in
 * place, which never enters the chat, or ask the assistant, which already has
 * the selection as its context. Each reader finds its own selection.
 *
 * @example
 * <SelectionActionBar key={selection.text} selection={selection} onDismiss={dismiss} />
 */
export function SelectionActionBar({
  selection,
  onDismiss,
}: {
  selection: SettledSelection;
  onDismiss: () => void;
}) {
  const workspace = useAssistantWorkspace();
  const [open, setOpen] = useState(false);
  const tooLong = selection.text.length > LIMITS.assistantMessageMaxChars;
  const title = selection.text.replace(/\s+/g, " ").slice(0, 100);
  const barRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{
    left: number;
    top: number;
  } | null>(null);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const update = () => {
      const { width, height } = bar.getBoundingClientRect();
      if (!width || !height) return;
      const margin = 8;
      const gap = 12;
      const rect = selection.rect;
      const maxLeft = Math.max(margin, window.innerWidth - width - margin);
      const maxTop = Math.max(margin, window.innerHeight - height - margin);
      // Keep clear of browser selection menus, which appear near the selection
      // endpoint. Prefer below-left, then above when the left side is crowded.
      const fitsLeft = rect.left - width - gap >= margin;
      const left = Math.max(
        margin,
        Math.min(fitsLeft ? rect.left - width - gap : rect.left, maxLeft),
      );
      let top = fitsLeft ? rect.bottom + gap : rect.top - height - gap;
      if (top < margin) top = rect.bottom + gap;
      if (top > maxTop) top = rect.top - height - gap;
      top = Math.max(margin, Math.min(top, maxTop));
      setPosition((previous) =>
        previous?.left === left && previous.top === top
          ? previous
          : { left, top },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [selection.rect]);
  return createPortal(
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) onDismiss();
      }}
    >
      {/* Pressing the bar must not collapse the selection it acts on. */}
      <div
        ref={barRef}
        data-selection-actions=""
        className="fixed z-overlay flex items-center gap-1 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
        style={{
          left: position?.left ?? 0,
          top: position?.top ?? 0,
          visibility: position ? "visible" : "hidden",
        }}
        onPointerDown={(event) => event.preventDefault()}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Explain selected text"
            className="data-[state=open]:bg-muted"
          >
            <LightbulbIcon aria-hidden />
            Explain
          </Button>
        </PopoverTrigger>
        {workspace ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label="Ask assistant about selected text"
            onClick={() => {
              workspace.openComposer();
              onDismiss();
            }}
          >
            <CONCEPT_ICONS.assistant aria-hidden />
            Ask
          </Button>
        ) : null}
      </div>
      <PopoverPortal>
        <PopoverContent
          data-selection-actions=""
          aria-label={`Explanation of ${title}`}
          align="start"
          sideOffset={6}
          className="max-h-[min(24rem,calc(100svh-2rem),var(--radix-popover-content-available-height,24rem))] w-80 overflow-auto p-4"
          // Focus the card itself: starting on Close would ring it for no reason.
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            if (event.currentTarget instanceof HTMLElement)
              event.currentTarget.focus();
          }}
          onCloseAutoFocus={(event) => event.preventDefault()}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="min-w-0 truncate text-sm font-semibold">{title}</h3>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="shrink-0"
              aria-label="Close explanation"
              onClick={onDismiss}
            >
              <XIcon aria-hidden weight="bold" className="size-4" />
            </Button>
          </div>
          {tooLong ? (
            <p role="alert" className="text-sm text-muted-foreground">
              Select a shorter passage to explain (up to{" "}
              {LIMITS.assistantMessageMaxChars.toLocaleString("en-US")}{" "}
              characters).
            </p>
          ) : (
            open && <ExplanationResult selection={selection} />
          )}
        </PopoverContent>
      </PopoverPortal>
    </Popover>,
    document.body,
  );
}

function ExplanationResult({ selection }: { selection: ExplanationSelection }) {
  const query = useQuery(selectionExplanationQuery(selection));
  if (query.isPending) {
    return (
      <div role="status" className="space-y-2 py-0.5">
        <span className="sr-only">Explaining selection</span>
        <Skeleton className="h-3.5 w-full" />
        <Skeleton className="h-3.5 w-11/12" />
        <Skeleton className="h-3.5 w-2/3" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex items-center gap-2">
        <p
          role="alert"
          className={cn(
            "min-w-0 flex-1 text-sm",
            getStatusToneClasses("danger").text,
          )}
        >
          {readAssistantErrorMessage(query.error)}
        </p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="shrink-0"
          onClick={() => void query.refetch()}
        >
          <ArrowClockwiseIcon aria-hidden />
          Retry
        </Button>
      </div>
    );
  }
  return (
    <p className="whitespace-pre-line text-sm leading-relaxed">
      {query.data.text}
    </p>
  );
}
