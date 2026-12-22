"use client";

import { useQuery } from "@tanstack/react-query";
import type { SearchData } from "@/features/search/types";
import { libraryKeys } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import { useDebouncedValue } from "@/lib/react/use-debounced-value";
import { fetchSearchData } from "@/lib/read-api/search";

const NO_SEARCH_DATA: SearchData = {
  notes: [],
  files: [],
  quizzes: [],
  conceptMaps: [],
  flashcards: [],
};

interface SearchResults {
  notes: SearchData["notes"];
  files: SearchData["files"];
  quizzes: SearchData["quizzes"];
  conceptMaps: SearchData["conceptMaps"];
  flashcards: SearchData["flashcards"];
  /** True while a typed query has no matches to show yet. */
  isSearching: boolean;
  /** True when the server search failed, so an empty list means "unknown". */
  hasError: boolean;
  retry: () => void;
  /** Trimmed query to highlight. */
  highlightQuery: string;
}

/**
 * Loads the library matches for `query` (debounced). Nothing loads until the
 * query reaches the search minimum, and a refined query keeps the previous
 * matches on screen until its own arrive, so typing never blanks the list.
 */
export function useSearchResults(
  query: string,
  userId: string,
  open: boolean,
): SearchResults {
  const debouncedQuery = useDebouncedValue(query, 200).trim();
  const isAuthenticated = userId.length > 0;
  const canSearch =
    isAuthenticated && debouncedQuery.length >= LIMITS.searchQueryMin;

  const searchQuery = useQuery({
    queryKey: libraryKeys.searchResults(userId, debouncedQuery),
    queryFn: () => fetchSearchData(debouncedQuery),
    enabled: open && canSearch,
    placeholderData: (previousData) => previousData,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 15,
  });

  const retry = () => void searchQuery.refetch();
  if (!isAuthenticated || query.trim().length < LIMITS.searchQueryMin) {
    return idleResults(false, retry);
  }
  if (!canSearch) {
    // Typed past the minimum but still debouncing.
    return idleResults(true, retry);
  }
  const { notes, files, quizzes, conceptMaps, flashcards } =
    searchQuery.data ?? NO_SEARCH_DATA;
  return {
    notes,
    files,
    quizzes,
    conceptMaps,
    flashcards,
    isSearching: searchQuery.isPending,
    hasError: searchQuery.isError,
    retry,
    highlightQuery: debouncedQuery,
  };
}

function idleResults(isSearching: boolean, retry: () => void): SearchResults {
  return {
    ...NO_SEARCH_DATA,
    isSearching,
    hasError: false,
    retry,
    highlightQuery: "",
  };
}
