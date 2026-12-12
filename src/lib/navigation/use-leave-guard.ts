"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useBeforeUnload } from "@/lib/editor/use-before-unload";

type LeaveAction = () => void;
type LeaveGuard = (proceed: LeaveAction) => void;

/** The screen holding work that leaving would drop; one at a time. */
let activeGuard: LeaveGuard | null = null;

/**
 * Runs `proceed` at once unless an active screen guard asks the user first
 * (for example, moving or leaving an in-progress quiz attempt).
 *
 * @example guardLeave(() => void moveDocument(...));
 */
export function guardLeave(proceed: LeaveAction): void {
  if (activeGuard) activeGuard(proceed);
  else proceed();
}

/**
 * The app router, with `push` and `replace` handed to a screen that holds
 * unfinished work (see `useLeaveGuard`) instead of leaving it. Use it for
 * navigation that does not come from a link: search, toasts, dialogs.
 *
 * @example const router = useGuardedRouter(); router.push(href);
 */
export function useGuardedRouter() {
  const router = useRouter();
  return {
    ...router,
    push: (href: string) => guardLeave(() => router.push(href)),
    replace: (href: string) => guardLeave(() => router.replace(href)),
  };
}

/**
 * While `enabled`, leaving asks first: reload and tab close get the browser's
 * prompt, and in-app links, `useGuardedRouter`, and `guardLeave` call
 * `onBlocked` with the continuation instead of running it immediately.
 * The browser's back button is not caught.
 *
 * @example useLeaveGuard(hasAnswers, (proceed) => setPendingLeave(() => proceed));
 */
export function useLeaveGuard(enabled: boolean, onBlocked: LeaveGuard): void {
  const router = useRouter();
  const latest = useRef(onBlocked);
  latest.current = onBlocked;
  useBeforeUnload(enabled);

  useEffect(() => {
    if (!enabled) return;
    const guard: LeaveGuard = (proceed) => latest.current(proceed);
    activeGuard = guard;

    // Capture on the document runs before React's handlers on the root, so
    // stopping here keeps Next's Link from navigating.
    function handleClick(event: MouseEvent) {
      const href = leavingHref(event);
      if (href === null) return;
      event.preventDefault();
      event.stopPropagation();
      guard(() => router.push(href));
    }
    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      if (activeGuard === guard) activeGuard = null;
    };
  }, [enabled, router]);
}

/** The in-app destination of a plain click on a link to another page. */
function leavingHref(event: MouseEvent): string | null {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  ) {
    return null;
  }
  const anchor = event.target.closest("a[href]");
  if (
    !(anchor instanceof HTMLAnchorElement) ||
    (anchor.target && anchor.target !== "_self") ||
    anchor.hasAttribute("download")
  ) {
    return null;
  }
  const url = new URL(anchor.href, window.location.href);
  if (url.origin !== window.location.origin) return null;
  if (
    url.pathname === window.location.pathname &&
    url.search === window.location.search
  ) {
    return null;
  }
  return url.pathname + url.search + url.hash;
}
