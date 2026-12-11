"use client";

import { useQuery } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useManagerPageState } from "@/components/shared/use-manager-page-state";
import type {
  FlashcardManagePage,
  FlashcardSelectionItem,
} from "@/features/flashcards/types";
import type { FlashcardManageFilter } from "@/features/flashcards/validation";
import { flashcardsManageQuery } from "@/lib/client-cache/queries";
import { LIMITS } from "@/lib/config/limits";
import type { RichTextDocument } from "@/lib/editor/document";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination/page-size";
import { fetchFlashcardManageSelectionItems } from "@/lib/read-api/flashcards";

const flashcardManagerSearchDebounceMs = 200;
const emptyManageItems: FlashcardManagePage["items"] = [];

interface UseFlashcardsManagerControllerOptions {
  initialPageData: FlashcardManagePage;
  initialFolderId?: string;
  initialSearch?: string;
  initialFilter?: FlashcardManageFilter;
  initialPageSize: number;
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

function buildManageSearch({
  folderId,
  pageSize,
  search,
  filter,
}: Readonly<{
  folderId?: string;
  pageSize: number;
  search: string;
  filter?: FlashcardManageFilter;
}>) {
  const query = new URLSearchParams();

  if (folderId) query.set("folderId", folderId);
  if (search) query.set("search", search);
  if (filter) query.set("filter", filter);
  if (pageSize !== DEFAULT_PAGE_SIZE) query.set("pageSize", String(pageSize));

  const encoded = query.toString();
  return encoded ? `?${encoded}` : "";
}

export function useFlashcardsManagerController({
  initialPageData,
  initialFolderId,
  initialSearch,
  initialFilter,
  initialPageSize,
}: Readonly<UseFlashcardsManagerControllerOptions>) {
  const pathname = usePathname();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [dialog, setDialog] = useState<FlashcardManagerDialog>(null);
  const [selectedFlashcardIds, setSelectedFlashcardIdsState] = useState<
    string[]
  >([]);
  const [selectedMarksById, setSelectedMarksById] = useState<
    Record<string, FlashcardSelectionItem>
  >({});
  const [isSelectingAllMatching, setIsSelectingAllMatching] = useState(false);
  const selectAllRequestIdRef = useRef(0);
  const [selectedFolderId, setSelectedFolderId] = useState<string | undefined>(
    initialFolderId,
  );
  const pageSize = initialPageSize;
  const pathnameRef = useRef(pathname);
  const routerRef = useRef(router);
  const hasSyncedUrlRef = useRef(false);
  pathnameRef.current = pathname;
  routerRef.current = router;
  const selectedFolderIdRef = useRef(selectedFolderId);
  selectedFolderIdRef.current = selectedFolderId;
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
    initialFilter,
    initialSearchQuery: initialSearch ?? "",
    searchDebounceMs: flashcardManagerSearchDebounceMs,
    onSearchChange: clearSelection,
    onFilterChange: clearSelection,
  });

  useEffect(() => {
    if (!hasSyncedUrlRef.current) {
      hasSyncedUrlRef.current = true;
      return;
    }

    const search = buildManageSearch({
      folderId: selectedFolderIdRef.current,
      pageSize,
      search: resolvedSearchQuery,
      filter,
    });

    startTransition(() => {
      routerRef.current.replace(`${pathnameRef.current}${search}`);
    });
  }, [pageSize, resolvedSearchQuery, filter]);

  function handleFolderChange(nextFolderId: string | undefined) {
    clearSelection();
    setSelectedFolderId(nextFolderId);

    const search = buildManageSearch({
      folderId: nextFolderId,
      pageSize,
      search: resolvedSearchQuery,
      filter,
    });

    startTransition(() => {
      router.replace(`${pathname}${search}`);
    });
  }

  const managePageQuery = useQuery({
    ...flashcardsManageQuery({
      pageIndex,
      pageSize,
      folderId: selectedFolderId,
      search: resolvedSearchQuery,
      filter,
    }),
    initialData:
      pageIndex === 0 &&
      (selectedFolderId ?? undefined) === (initialFolderId ?? undefined) &&
      resolvedSearchQuery === (initialSearch ?? "") &&
      filter === initialFilter
        ? initialPageData
        : undefined,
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
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const maxIndex = pageCount - 1;

    if (pageIndex > maxIndex) {
      setPageIndex(maxIndex);
    }
  }, [pageIndex, pageSize, total, setPageIndex]);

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
    setSelectedFolderId,
    setSelectedFlashcardIds,
    handleFolderChange,
    total,
    pageSize,
  };
}
