"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { invalidateFlashcardViews } from "@/lib/client-cache/invalidation";

/**
 * Refreshes the server-rendered app shell (sidebar due-card badges) when a
 * review session page unmounts after any review write. Grade and undo actions
 * skip `revalidateAppShell` because Server Actions run one at a time per
 * client: re-rendering the layout and page after every grade would queue each
 * save and the undo behind ~10 queries, and a mid-session refresh would
 * redirect the session page away when the last due card is graded. The sidebar
 * is hidden on session pages. Client flashcard caches also expire here, so
 * syncing once on the way out (exit, browser back, or navigation) is enough.
 * The summary shows before the last saves land and only Exit waits for them,
 * so the refresh waits for writes still in flight when the page goes.
 *
 * @example
 * const trackShellWrite = useAppShellRefreshAfterReview();
 * await trackShellWrite(reviewFlashcard(input));
 */
export function useAppShellRefreshAfterReview() {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Null until the session writes anything; then the writes still in flight.
  const writesRef = useRef<Set<Promise<unknown>> | null>(null);

  useEffect(() => {
    const sessionWritesRef = writesRef;
    return () => {
      const writes = sessionWritesRef.current;
      if (!writes) return;
      void Promise.allSettled(writes).then(() => {
        void invalidateFlashcardViews(queryClient);
        router.refresh();
      });
    };
  }, [router, queryClient]);

  return function trackShellWrite<T>(write: Promise<T>): Promise<T> {
    writesRef.current ??= new Set();
    const writes = writesRef.current;
    writes.add(write);
    const forget = () => writes.delete(write);
    write.then(forget, forget);
    return write;
  };
}
