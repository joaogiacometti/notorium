"use client";

import { useEffect, useRef } from "react";
import { useAssistantWorkspace } from "@/components/assistant/assistant-workspace-context";
import type { StudyContext } from "@/features/assistant/study-context";

/** Register live study material, restoring the underlying surface on unmount.
 * Surfaces whose context can narrow to a selection also pass how to drop it.
 * @example useStudyContext(context);
 */
export function useStudyContext(
  context: StudyContext | null,
  clearSelection?: () => void,
): void {
  useLazyStudyContext(
    () => context,
    context ? JSON.stringify(context) : null,
    clearSelection,
  );
}

/**
 * Register study material computed on demand rather than on every render.
 * `refreshKey` controls when the assistant header chip refreshes; `null`
 * unregisters the surface.
 *
 * @example useLazyStudyContext(() => buildDocumentContext(...), `${id}\0${title}`);
 */
export function useLazyStudyContext(
  snapshot: () => StudyContext | null,
  refreshKey: string | null,
  clearSelection?: () => void,
): void {
  const workspace = useAssistantWorkspace();
  const registerContext = workspace?.registerContext;
  const refreshContext = workspace?.refreshContext;
  const latest = useRef({ snapshot, clearSelection, refreshKey });
  latest.current = { snapshot, clearSelection, refreshKey };
  const lastRefreshedKey = useRef<string | null>(refreshKey);
  const enabled = refreshKey !== null;

  useEffect(() => {
    if (!enabled || !registerContext) return;
    lastRefreshedKey.current = latest.current.refreshKey;
    return registerContext(
      () => latest.current.snapshot(),
      () => latest.current.clearSelection?.(),
    );
  }, [enabled, registerContext]);

  useEffect(() => {
    if (refreshKey === null || refreshKey === lastRefreshedKey.current) {
      lastRefreshedKey.current = refreshKey;
      return;
    }
    lastRefreshedKey.current = refreshKey;
    refreshContext?.();
  }, [refreshKey, refreshContext]);
}
