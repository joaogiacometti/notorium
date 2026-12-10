"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  createContext,
  type ReactNode,
  type RefObject,
  Suspense,
  useContext,
  useEffect,
  useRef,
} from "react";
import { isReviewSessionPath } from "@/lib/navigation/detail-page-back-link";
import {
  type ReviewExitTarget,
  readStoredReviewReturnHref,
  resolveReviewExitTarget,
  writeStoredReviewReturnHref,
} from "@/lib/navigation/review-return";

interface ReviewExitOptions {
  folderId?: string;
  deletedCardIds?: ReadonlySet<string>;
}

type GetReviewExitTarget = (options: ReviewExitOptions) => ReviewExitTarget;

interface ReviewReturnState {
  lastSeenHref: string | null;
  lastNonReviewHref: string | null;
  canGoBack: boolean;
}

const defaultGetReviewExitTarget: GetReviewExitTarget = ({
  folderId,
  deletedCardIds,
}) =>
  resolveReviewExitTarget({
    canGoBack: false,
    returnHref: readStoredReviewReturnHref(),
    folderId,
    deletedCardIds,
  });

const ReviewReturnContext = createContext<GetReviewExitTarget>(
  defaultGetReviewExitTarget,
);

/**
 * Tracks the last non-review route in the authenticated app shell so exiting
 * `/review` returns to where the user came from instead of always landing on
 * `/flashcards`. Stored in a ref so route changes do not re-render consumers.
 */
export function ReviewReturnProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const stateRef = useRef<ReviewReturnState>({
    lastSeenHref: null,
    lastNonReviewHref: null,
    canGoBack: false,
  });

  function getExitTarget({ folderId, deletedCardIds }: ReviewExitOptions) {
    return resolveReviewExitTarget({
      canGoBack: stateRef.current.canGoBack,
      returnHref:
        stateRef.current.lastNonReviewHref ?? readStoredReviewReturnHref(),
      folderId,
      deletedCardIds,
    });
  }

  return (
    <ReviewReturnContext.Provider value={getExitTarget}>
      <Suspense fallback={null}>
        <ReviewReturnTracker stateRef={stateRef} />
      </Suspense>
      {children}
    </ReviewReturnContext.Provider>
  );
}

function ReviewReturnTracker({
  stateRef,
}: Readonly<{ stateRef: RefObject<ReviewReturnState> }>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    if (!pathname) {
      return;
    }

    const href = search ? `${pathname}?${search}` : pathname;
    const prev = stateRef.current;
    if (href === prev.lastSeenHref) {
      return;
    }

    if (!isReviewSessionPath(pathname)) {
      stateRef.current = {
        lastSeenHref: href,
        lastNonReviewHref: href,
        canGoBack: false,
      };
      writeStoredReviewReturnHref(href);
      return;
    }

    stateRef.current = {
      lastSeenHref: href,
      lastNonReviewHref: prev.lastNonReviewHref,
      canGoBack:
        prev.lastSeenHref !== null &&
        prev.lastSeenHref === prev.lastNonReviewHref,
    };
  }, [pathname, search, stateRef]);

  return null;
}

export function useReviewExitTarget(): GetReviewExitTarget {
  return useContext(ReviewReturnContext);
}
