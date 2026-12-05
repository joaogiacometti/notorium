"use client";

import { useEffect, useEffectEvent, useRef } from "react";

const SAVE_DELAY_MS = 1500;

interface ReadingPositionSaveOptions<Position> {
  fileId: string;
  /** Null until the reader has shown a position. */
  position: Position | null;
  /** Names a position, so one already saved isn't sent again. */
  keyOf: (position: Position) => string;
  /** The saved position the reader opened at, if any. */
  initialKey: string | null;
  save: (fileId: string, position: Position) => Promise<unknown>;
}

/**
 * Saves where the reader is once moving settles, and right away when the tab
 * is hidden, closed, or the reader unmounts. A failed save is dropped: the
 * next move retries, and losing one update is harmless.
 *
 * @example
 * useReadingPositionSave({ fileId, position: { page, pageCount }, keyOf: (at) => String(at.page), initialKey: String(initialPage), save: (id, at) => saveFileReadingPage({ id, ...at }) });
 */
export function useReadingPositionSave<Position>({
  fileId,
  position,
  keyOf,
  initialKey,
  save,
}: ReadingPositionSaveOptions<Position>): void {
  const pending = useRef<Position | null>(null);
  const savedKey = useRef(initialKey);
  const key = position === null ? null : keyOf(position);
  const latestPosition = useEffectEvent(() => position);
  // Takes the file the position was read in, which a cleanup outlives.
  const flush = useEffectEvent((readIn: string) => {
    const next = pending.current;
    pending.current = null;
    if (next === null) return;
    const nextKey = keyOf(next);
    if (nextKey === savedKey.current) return;
    savedKey.current = nextKey;
    save(readIn, next).catch(() => {
      savedKey.current = null;
    });
  });

  useEffect(() => {
    if (key === null) return;
    pending.current = latestPosition();
    const timer = window.setTimeout(() => flush(fileId), SAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [fileId, key]);

  useEffect(() => {
    const flushNow = () => flush(fileId);
    function flushWhenHidden() {
      if (document.visibilityState === "hidden") flushNow();
    }
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("pagehide", flushNow);
    return () => {
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("pagehide", flushNow);
      flushNow();
    };
  }, [fileId]);
}
