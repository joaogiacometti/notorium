"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import { useManagerPageState } from "@/components/shared/use-manager-page-state";
import type {
  FlashcardManagePage,
  FlashcardSelectionItem,
} from "@/features/flashcards/types";
import type {
  FlashcardManageFilter,
  FlashcardsManageQueryInput,
} from "@/features/flashcards/validation";
import { flashcardsManageQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import { getFlashcardsHref } from "@/lib/navigation/detail-page-back-link";
import { fetchFlashcardManageSelectionItems } from "@/lib/read-api/flashcards";

const flashcardManagerSearchDebounceMs = 200;
const emptyManageItems: FlashcardManagePage["items"] = [];

interface UseFlashcardsManagerControllerOptions {
  initialPageData: FlashcardManagePage;
  initialList: FlashcardsManageQueryInput;
}

export type FlashcardTarget = {
  id: string;
  front: RichTextDocument;
};

type FlashcardManagerDialog =
  | { kind: "create" | "bulk-delete" | "bulk-move" | "bulk-reset" }
  | { kind: "delete" | "move" | "reset"; target: FlashcardTarget }
  | null;

function toSelectionItem(
  card: FlashcardManagePage["items"][number],
): FlashcardSelectionItem {
  return {
    id: card.id,
    studyLater: card.studyLaterAt !== null,
    archived: card.archivedAt !== null,
  };
}

export function useFlashcardsManagerController({
  initialPageData,
  initialList,
}: Readonly<UseFlashcardsManagerControllerOptions>) {
  const router = useRouter();
  const [isScopeChanging, startScopeChange] = useTransition();
  const [dialog, setDialog] = useState<FlashcardManagerDialog>(null);
  const [selectedFlashcardIds, setSelectedFlashcardIdsState] = useState<
    string[]
  >([]);
  const [selectedMarksById, setSelectedMarksById] = useState<
    Record<string, FlashcardSelectionItem>
  >({});
  const [isSelectingAllMatching, setIsSelectingAllMatching] = useState(false);
  const selectAllRequestIdRef = useRef(0);
  const { folderId: selectedFolderId, pageSize } = initialList;

  function clearSelection() {
    selectAllRequestIdRef.current += 1;
    setIsSelectingAllMatching(false);
    setSelectedFlashcardIdsState([]);
    setSelectedMarksById({});
  }

  const {
    filter,
    pageIndex,
    resolvedSearchQuery,
    searchQuery,
    setFilter,
    setPageIndex,
    setSearchQuery,
  } = useManagerPageState<FlashcardManageFilter | undefined>({
    initialFilter: initialList.filter,
    initialPageIndex: initialList.pageIndex,
    initialSearchQuery: initialList.search,
    searchDebounceMs: flashcardManagerSearchDebounceMs,
    onSearchChange: clearSelection,
    onFilterChange: clearSelection,
  });

  const listContext = {
    folderId: selectedFolderId,
    pageSize,
    pageIndex,
    search: resolvedSearchQuery.trim(),
    filter,
  };
  const href = getFlashcardsHref(listContext);
  const previousHref = useRef(href);

  function changeFolder(folderId?: string) {
    // Include the latest keystrokes even if the search debounce hasn't fired.
    const next = getFlashcardsHref({
      ...listContext,
      folderId,
      search: searchQuery,
      pageIndex: 0,
    });
    startScopeChange(() => router.replace(next, { scroll: false }));
  }

  // Sidebar and browser navigation can replace the list without unmounting it.
  // An echo of our own URL change must leave newer typing and selection alone.
  const incoming = getFlashcardsHref(initialList);
  const previousIncoming = useRef(incoming);
  const restoreList = useEffectEvent(() => {
    setSearchQuery(initialList.search ?? "");
    setFilter(initialList.filter);
    setPageIndex(initialList.pageIndex);
  });
  useEffect(() => {
    if (incoming !== previousIncoming.current) {
      previousIncoming.current = incoming;
      if (incoming !== previousHref.current) {
        previousHref.current = incoming;
        restoreList();
        return;
      }
    }
    if (
      isScopeChanging ||
      previousHref.current === href ||
      searchQuery !== resolvedSearchQuery
    )
      return;
    previousHref.current = href;
    router.replace(href, { scroll: false });
  }, [
    incoming,
    href,
    isScopeChanging,
    router,
    searchQuery,
    resolvedSearchQuery,
  ]);

  const managePageQuery = useQuery({
    ...flashcardsManageQuery(listContext),
    initialData: href === incoming ? initialPageData : undefined,
    placeholderData: (previousData) => previousData,
  });

  const flashcards = managePageQuery.data?.items ?? emptyManageItems;
  const total = managePageQuery.data?.total ?? 0;
  const folderCardCount = managePageQuery.data?.folderCardCount ?? 0;
  const isAtFolderLimit =
    !managePageQuery.isError &&
    selectedFolderId !== undefined &&
    folderCardCount >= LIMITS.maxFlashcardsPerFolder;

  useEffect(() => {
    if (managePageQuery.isError) {
      selectAllRequestIdRef.current += 1;
      setIsSelectingAllMatching(false);
      setSelectedFlashcardIdsState([]);
      setSelectedMarksById({});
    }
  }, [managePageQuery.isError]);

  useEffect(
    () => () => {
      selectAllRequestIdRef.current += 1;
    },
    [],
  );

  useEffect(() => {
    if (!managePageQuery.data || managePageQuery.isPlaceholderData) return;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const maxIndex = pageCount - 1;

    if (pageIndex > maxIndex) {
      setPageIndex(maxIndex);
    }
  }, [
    pageIndex,
    pageSize,
    total,
    setPageIndex,
    managePageQuery.data,
    managePageQuery.isPlaceholderData,
  ]);

  function setSelectedFlashcardIds(nextIds: string[]) {
    selectAllRequestIdRef.current += 1;
    setIsSelectingAllMatching(false);
    setSelectedFlashcardIdsState(nextIds);
    const pageCardsById = new Map(flashcards.map((card) => [card.id, card]));
    setSelectedMarksById((current) => {
      const next: Record<string, FlashcardSelectionItem> = {};
      for (const id of nextIds) {
        const pageCard = pageCardsById.get(id);
        if (pageCard) next[id] = toSelectionItem(pageCard);
        else if (current[id]) next[id] = current[id];
      }
      return next;
    });
  }

  async function selectAllMatching() {
    if (isSelectingAllMatching) return;
    const requestId = selectAllRequestIdRef.current + 1;
    selectAllRequestIdRef.current = requestId;
    setIsSelectingAllMatching(true);
    try {
      const items = await fetchFlashcardManageSelectionItems({
        folderId: selectedFolderId,
        search: resolvedSearchQuery || undefined,
        filter,
      });
      if (selectAllRequestIdRef.current !== requestId) return;
      setSelectedFlashcardIdsState(items.map((item) => item.id));
      setSelectedMarksById(
        Object.fromEntries(items.map((item) => [item.id, item])),
      );
    } catch {
      if (selectAllRequestIdRef.current !== requestId) return;
      toast.error("Could not select all flashcards. Try again.");
    } finally {
      if (selectAllRequestIdRef.current === requestId) {
        setIsSelectingAllMatching(false);
      }
    }
  }

  return {
    dialog,
    flashcards,
    isAtFolderLimit,
    changeFolder,
    isScopeChanging,
    isSelectingAllMatching,
    folderCardCount,
    managePageQuery,
    pageIndex,
    clearSelection,
    resolvedSearchQuery,
    searchQuery,
    selectAllMatching,
    selectedFolderId,
    selectedFlashcardIds,
    selectedMarksById,
    filter,
    setFilter,
    setDialog,
    setPageIndex,
    setSearchQuery,
    listContext,
    listHref: href,
    setSelectedFlashcardIds,
    total,
    pageSize,
  };
}
