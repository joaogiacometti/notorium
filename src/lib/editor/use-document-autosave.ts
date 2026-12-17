"use client";

import { useEffect, useRef, useState } from "react";
import { documentSnapshot } from "@/lib/editor/document-snapshot";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";

/** "invalid": the draft can't be saved as is, so retrying without an edit is pointless. */
export type AutosaveOutcome = "saved" | "invalid" | "failed";

interface DocumentAutosaveOptions<T> {
  documentId: string;
  value: T;
  initialValue: T;
  blocked?: boolean;
  persist: (value: T) => Promise<AutosaveOutcome>;
  onError: () => void;
}

const SAVED_INDICATOR_MS = 2000;

interface AutosaveSession<T> {
  documentId: string;
  value: T;
  savedSnapshot: string;
  blocked: boolean;
  saving: boolean;
  saved: boolean;
  savedTimer: ReturnType<typeof setTimeout> | null;
  failed: boolean;
  invalid: boolean;
  mounted: boolean;
  persist: (value: T) => Promise<AutosaveOutcome>;
  onError: () => void;
  notify: () => void;
}

interface DocumentAutosaveState {
  isSaving: boolean;
  isSaved: boolean;
  hasError: boolean;
  isInvalid: boolean;
  retry: () => void;
}

export function useDocumentAutosave<T>(
  options: DocumentAutosaveOptions<T>,
): DocumentAutosaveState {
  const session = useAutosaveSession(options);
  const snapshot = documentSnapshot(options.value);
  useAutosaveLifecycle(session);
  useAutosaveTimer(session, snapshot);
  useBeforeUnload(
    snapshot !== session.savedSnapshot || session.saving || session.blocked,
  );
  return {
    isSaving: session.saving,
    isSaved: session.saved,
    hasError: session.failed,
    isInvalid: session.invalid,
    retry: () => void flushDocumentSession(session),
  };
}

function useAutosaveSession<T>(
  options: DocumentAutosaveOptions<T>,
): AutosaveSession<T> {
  const [, redraw] = useState(0);
  const sessionRef = useRef<AutosaveSession<T> | null>(null);
  if (sessionRef.current?.documentId !== options.documentId) {
    sessionRef.current = createAutosaveSession(options, () =>
      redraw((n) => n + 1),
    );
  }
  const session = sessionRef.current;
  // Each document owns its queue even after teardown; later renders only refresh its pending snapshot.
  Object.assign(session, options, { blocked: options.blocked ?? false });
  return session;
}

function createAutosaveSession<T>(
  options: DocumentAutosaveOptions<T>,
  notify: () => void,
): AutosaveSession<T> {
  return {
    ...options,
    blocked: options.blocked ?? false,
    savedSnapshot: documentSnapshot(options.initialValue),
    saving: false,
    saved: false,
    savedTimer: null,
    failed: false,
    invalid: false,
    mounted: false,
    notify,
  };
}

function clearSavedIndicator<T>(session: AutosaveSession<T>): void {
  if (session.savedTimer !== null) {
    clearTimeout(session.savedTimer);
    session.savedTimer = null;
  }
  if (session.saved) {
    session.saved = false;
  }
}

function useAutosaveLifecycle<T>(session: AutosaveSession<T>): void {
  useEffect(() => {
    session.mounted = true;
    return () => {
      session.mounted = false;
      clearSavedIndicator(session);
      void flushDocumentSession(session);
    };
  }, [session]);
}

function useAutosaveTimer<T>(
  session: AutosaveSession<T>,
  snapshot: string,
): void {
  const wasBlocked = useRef(session.blocked);
  useEffect(() => {
    const uploadFinished = wasBlocked.current && !session.blocked;
    wasBlocked.current = session.blocked;
    if (snapshot === session.savedSnapshot || session.blocked) return;
    if (session.saved) {
      clearSavedIndicator(session);
      if (session.mounted) session.notify();
    }
    const timer = setTimeout(
      () => void flushDocumentSession(session),
      uploadFinished ? 0 : 800,
    );
    return () => clearTimeout(timer);
  }, [session, snapshot, session.blocked]);
}

async function flushDocumentSession<T>(
  session: AutosaveSession<T>,
): Promise<void> {
  if (session.saving || session.blocked) return;
  const value = session.value;
  const snapshot = documentSnapshot(value);
  if (snapshot === session.savedSnapshot) return;
  clearSavedIndicator(session);
  session.saving = true;
  session.failed = false;
  if (session.mounted) session.notify();
  const outcome = await persistDocumentSnapshot(session, value);
  session.saving = false;
  session.failed = outcome === "failed";
  session.invalid = outcome === "invalid";
  const hasQueuedEdits = documentSnapshot(session.value) !== snapshot;
  if (outcome === "saved") {
    session.savedSnapshot = snapshot;
    if (!hasQueuedEdits && session.mounted) {
      session.saved = true;
      session.savedTimer = setTimeout(() => {
        session.savedTimer = null;
        session.saved = false;
        if (session.mounted) session.notify();
      }, SAVED_INDICATOR_MS);
    }
  }
  if (session.mounted) session.notify();
  if (hasQueuedEdits) await flushDocumentSession(session);
}

async function persistDocumentSnapshot<T>(
  session: AutosaveSession<T>,
  value: T,
): Promise<AutosaveOutcome> {
  try {
    return await session.persist(value);
  } catch {
    session.onError();
    return "failed";
  }
}
