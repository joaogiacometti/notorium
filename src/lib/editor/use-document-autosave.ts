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
  savedValue: T;
  savedSnapshot: string | null;
  observedValue: T;
  valueRevision: number;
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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function shallowValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!isPlainObject(left) || !isPlainObject(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every(
    (key) => Object.hasOwn(right, key) && Object.is(left[key], right[key]),
  );
}

function getSavedSnapshot<T>(session: AutosaveSession<T>): string {
  session.savedSnapshot ??= documentSnapshot(session.savedValue);
  return session.savedSnapshot;
}

function isSessionDirty<T>(session: AutosaveSession<T>): boolean {
  if (shallowValuesEqual(session.value, session.savedValue)) return false;
  return documentSnapshot(session.value) !== getSavedSnapshot(session);
}

export function useDocumentAutosave<T>(
  options: DocumentAutosaveOptions<T>,
): DocumentAutosaveState {
  const session = useAutosaveSession(options);
  useAutosaveLifecycle(session);
  useAutosaveTimer(session, session.valueRevision);
  useBeforeUnload(
    () => session.saving || session.blocked || isSessionDirty(session),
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
  if (!shallowValuesEqual(options.value, session.observedValue)) {
    session.observedValue = options.value;
    session.valueRevision += 1;
  }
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
    savedValue: options.initialValue,
    savedSnapshot: null,
    observedValue: options.initialValue,
    valueRevision: 0,
    blocked: options.blocked ?? false,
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
  valueRevision: number,
): void {
  const wasBlocked = useRef(session.blocked);
  useEffect(() => {
    const uploadFinished = wasBlocked.current && !session.blocked;
    wasBlocked.current = session.blocked;
    if (
      session.blocked ||
      valueRevision === 0 ||
      shallowValuesEqual(session.value, session.savedValue)
    ) {
      return;
    }
    if (session.saved) {
      clearSavedIndicator(session);
      if (session.mounted) session.notify();
    }
    const timer = setTimeout(
      () => void flushDocumentSession(session),
      uploadFinished ? 0 : 800,
    );
    return () => clearTimeout(timer);
  }, [session, valueRevision, session.blocked]);
}

async function flushDocumentSession<T>(
  session: AutosaveSession<T>,
): Promise<void> {
  if (session.saving || session.blocked) return;
  const value = session.value;
  if (shallowValuesEqual(value, session.savedValue)) return;
  const snapshot = documentSnapshot(value);
  if (snapshot === getSavedSnapshot(session)) {
    session.savedValue = value;
    return;
  }
  clearSavedIndicator(session);
  session.saving = true;
  session.failed = false;
  if (session.mounted) session.notify();
  const outcome = await persistDocumentSnapshot(session, value);
  session.saving = false;
  session.failed = outcome === "failed";
  session.invalid = outcome === "invalid";
  const hasQueuedEdits =
    !shallowValuesEqual(session.value, value) &&
    documentSnapshot(session.value) !== snapshot;
  if (outcome === "saved") {
    session.savedValue = value;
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
