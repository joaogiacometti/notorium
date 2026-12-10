"use client";

import { useEffect } from "react";
import { rememberLastDocument } from "@/app/actions/last-document";
import {
  LAST_DOCUMENT_COOKIE,
  type LastDocument,
  serializeLastDocument,
} from "@/lib/navigation/last-document";

/**
 * Records the open document as the one `/` reopens. Runs on every mount,
 * including Back/Forward restores from the router cache, and writes only when
 * the cookie names another document: each write re-renders the current route.
 */
export function RememberLastDocument({ kind, id }: Readonly<LastDocument>) {
  useEffect(() => {
    // Compared still encoded, as Next stores it, so a bad value can't throw.
    const saved = encodeURIComponent(serializeLastDocument({ kind, id }));
    if (
      document.cookie.split("; ").includes(`${LAST_DOCUMENT_COOKIE}=${saved}`)
    ) {
      return;
    }
    // Best effort: a lost write only means `/` reopens an older document.
    rememberLastDocument({ kind, id }).catch(() => {});
  }, [kind, id]);

  return null;
}
