"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AssistantPanelFrame } from "@/components/assistant/assistant-panel-frame";
import {
  type AssistantWorkspace,
  useAssistantWorkspace,
} from "@/components/assistant/assistant-workspace-context";
import { useAssistantPortalTarget } from "@/components/assistant/use-assistant-portal-target";
import { useAssistantToggleShortcut } from "@/components/assistant/use-assistant-toggle-shortcut";
import { Skeleton } from "@/components/ui/skeleton";
import { isPlainEscapeKey } from "@/lib/shortcuts/escape-layer";
import { cn } from "@/lib/utils";

function loadAssistantPanel() {
  return import("@/components/assistant/assistant-panel");
}

// Split out so the chat presentation stays out of every page's initial bundle, and
// preloaded once the page is idle. The frame shows while the chunk is still
// on its way, so the panel opens the instant the button is pressed.
const AssistantPanel = dynamic(
  () => loadAssistantPanel().then((module) => module.AssistantPanel),
  { ssr: false, loading: AssistantPanelPlaceholder },
);

/**
 * Global study assistant: one collapsible sidebar shared across pages, review,
 * and flashcard dialogs. Closing preserves the conversation and composer;
 * nothing is persisted, so a reload starts fresh.
 *
 * @example
 * <StudyAssistant />
 */
export function StudyAssistant() {
  const workspace = useAssistantWorkspace();
  return workspace ? <StudyAssistantSurface workspace={workspace} /> : null;
}

function StudyAssistantSurface({
  workspace,
}: Readonly<{ workspace: AssistantWorkspace }>) {
  const portal = useAssistantPortalTarget(workspace.registerPortalTarget);
  const { open, setOpen, inlineLauncher } = workspace;
  // Keep the panel mounted after its first open so hiding it is instant.
  const [opened, setOpened] = useState(false);
  if (open && !opened) setOpened(true);
  const restoreLauncherFocus = useRef(false);
  useEffect(() => {
    if (!open && restoreLauncherFocus.current) {
      inlineLauncher?.focus();
      restoreLauncherFocus.current = false;
    }
  }, [open, inlineLauncher]);

  useEffect(() => preloadWhenIdle(loadAssistantPanel), []);

  useAssistantToggleShortcut(() => {
    if (open) return minimize();
    setOpen(true);
  });

  // Focus would otherwise stay on a button inside the now-hidden panel.
  function minimize() {
    restoreLauncherFocus.current = true;
    setOpen(false);
  }

  const assistant =
    opened || open ? (
      <aside
        id="study-assistant-panel"
        aria-label="Assistant sidebar"
        data-study-assistant
        // Radix's scroll lock hides the page scrollbar while a dialog is
        // open; this class (react-remove-scroll-bar's zeroRight) keeps the
        // panel where the scrollbar left it instead of shifting right.
        className={cn(
          "right-scroll-bar-position pointer-events-auto fixed inset-y-0 right-0 w-full flex-col border-l bg-card shadow-lg print:hidden lg:w-96",
          open ? "flex" : "hidden",
        )}
        onKeyDown={(event) => {
          // React bubbles events from portals (e.g. a proposed-card dialog) up
          // to this ancestor; ignore anything outside the panel DOM.
          if (
            !(event.target instanceof Node) ||
            !event.currentTarget.contains(event.target)
          ) {
            return;
          }
          event.stopPropagation();
          if (open && isPlainEscapeKey(event)) {
            event.preventDefault();
            minimize();
          }
        }}
      >
        <AssistantPanel onMinimize={minimize} />
      </aside>
    ) : null;
  return (
    <>
      <div
        ref={portal.fallbackRef}
        className="fixed inset-0 z-chrome pointer-events-none"
      />
      {portal.target ? createPortal(assistant, portal.target) : null}
    </>
  );
}

// Mirrors the loaded panel (empty chat above the composer) so nothing shifts
// when the chunk arrives.
function AssistantPanelPlaceholder() {
  return (
    <AssistantPanelFrame busy>
      <div className="flex-1" />
      <div className="shrink-0 border-t p-3">
        <Skeleton className="h-11.5 rounded-lg" />
      </div>
    </AssistantPanelFrame>
  );
}

// Returns the effect cleanup. Safari has no requestIdleCallback.
function preloadWhenIdle(load: () => Promise<unknown>): () => void {
  const run = () => void load();
  if (typeof window.requestIdleCallback === "function") {
    const handle = window.requestIdleCallback(run, { timeout: 3000 });
    return () => window.cancelIdleCallback(handle);
  }

  const handle = window.setTimeout(run, 1500);
  return () => window.clearTimeout(handle);
}
