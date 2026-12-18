"use client";

import { useState } from "react";
import { useDebouncedValue } from "@/lib/react/use-debounced-value";

interface UseManagerPageStateOptions<TFilter> {
  initialFilter: TFilter;
  initialSearchQuery?: string;
  searchDebounceMs?: number;
  onSearchChange?: (value: string) => void;
  onFilterChange?: (value: TFilter) => void;
  initialPageIndex?: number;
}

export function useManagerPageState<TFilter>({
  initialFilter,
  initialSearchQuery = "",
  searchDebounceMs,
  onSearchChange,
  onFilterChange,
  initialPageIndex = 0,
}: Readonly<UseManagerPageStateOptions<TFilter>>) {
  const [pageIndex, setPageIndex] = useState(initialPageIndex);
  const [searchQuery, setSearchQueryState] = useState(initialSearchQuery);
  const resolvedSearchQuery = useDebouncedValue(searchQuery, searchDebounceMs);
  const [filter, setFilterState] = useState(initialFilter);

  function setSearchQuery(value: string) {
    setSearchQueryState(value);
    setPageIndex(0);
    onSearchChange?.(value);
  }

  function setFilter(value: TFilter) {
    setFilterState(value);
    setPageIndex(0);
    onFilterChange?.(value);
  }

  return {
    filter,
    pageIndex,
    resolvedSearchQuery,
    searchQuery,
    setFilter,
    setPageIndex,
    setSearchQuery,
  };
}
