"use client";

import { useSyncExternalStore } from "react";

/** Labels of the background jobs running per folder id. */
const busy = new Map<string, string[]>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Shows a spinner on a folder's tree row while a background job runs there,
 * with `label` for screen readers. Call the returned function when it ends.
 *
 * @example const release = markFolderBusy(folderId, "Generating a quiz"); await job; release();
 */
export function markFolderBusy(folderId: string, label: string): () => void {
  busy.set(folderId, [...(busy.get(folderId) ?? []), label]);
  notify();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const labels = [...(busy.get(folderId) ?? [])];
    labels.splice(labels.indexOf(label), 1);
    if (labels.length > 0) busy.set(folderId, labels);
    else busy.delete(folderId);
    notify();
  };
}

/**
 * The label of a job running in this folder, or `null` when none is.
 *
 * @example const busyLabel = useFolderBusyLabel(node.id);
 */
export function useFolderBusyLabel(folderId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => busy.get(folderId)?.[0] ?? null,
    () => null,
  );
}
