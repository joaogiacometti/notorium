"use client";

import { createContext, useContext } from "react";
import type { ContextFreeDialog } from "@/components/navbar/search-commands";

interface GlobalSearchControls {
  /** Opens the search dialog, the same one Cmd/Ctrl+K opens. */
  openSearch: () => void;
  /** Opens one of the search dialog's create dialogs. */
  openCreate: (dialog: ContextFreeDialog, folderId?: string) => void;
}

const noop = () => {};

const GlobalSearchContext = createContext<GlobalSearchControls>({
  openSearch: noop,
  openCreate: noop,
});

export const GlobalSearchProvider = GlobalSearchContext.Provider;

/**
 * The app shell's search and create dialogs, for entry points outside the
 * sidebar.
 *
 * @example
 * const { openCreate } = useGlobalSearch();
 * openCreate("note");
 */
export function useGlobalSearch(): GlobalSearchControls {
  return useContext(GlobalSearchContext);
}
