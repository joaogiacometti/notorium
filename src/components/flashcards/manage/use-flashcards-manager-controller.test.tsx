import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFlashcardsManagerController } from "@/components/flashcards/manage/use-flashcards-manager-controller";
import type { FlashcardManagePage } from "@/features/flashcards/types";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

type ManagerController = ReturnType<typeof useFlashcardsManagerController>;

const replace = vi.hoisted(() => vi.fn());
const fetchManagePageMock = vi.hoisted(() => vi.fn());
const fetchManageSelectionItemsMock = vi.hoisted(() => vi.fn());
const toastErrorMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn() }),
  usePathname: () => "/flashcards",
}));

vi.mock("sonner", () => ({
  toast: { error: toastErrorMock },
}));

vi.mock("@/lib/read-api/flashcards", () => ({
  fetchFlashcardsManagePage: fetchManagePageMock,
  fetchFlashcardManageSelectionItems: fetchManageSelectionItemsMock,
}));

const emptyPageData: FlashcardManagePage = {
  items: [],
  total: 0,
  folderCardCount: null,
};

function ControllerHarness({
  onController,
}: Readonly<{ onController: (controller: ManagerController) => void }>) {
  const controller = useFlashcardsManagerController({
    initialPageData: emptyPageData,
    initialList: { pageSize: 25, pageIndex: 0 },
  });

  onController(controller);
  return null;
}

describe("useFlashcardsManagerController", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;
  let controller: ManagerController;

  async function renderController() {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <ControllerHarness
            onController={(nextController) => {
              controller = nextController;
            }}
          />
        </QueryClientProvider>,
      );
    });
  }

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient();
    fetchManagePageMock.mockResolvedValue(emptyPageData);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  it.each(["studyLater", "struggling"] as const)(
    "reads the %s filter and resets to the first page",
    async (filter) => {
      await renderController();

      await act(async () => {
        controller.setPageIndex(2);
      });
      await act(async () => {
        controller.setFilter(filter);
      });

      expect(controller.pageIndex).toBe(0);
      await vi.waitFor(() =>
        expect(fetchManagePageMock).toHaveBeenLastCalledWith(
          expect.objectContaining({ pageIndex: 0, filter }),
        ),
      );
    },
  );

  it("keeps typed search and filters when changing folder before the debounce", async () => {
    await renderController();
    await act(async () => {
      controller.setFilter("archived");
      controller.setSearchQuery("b-tree");
    });
    await act(async () => controller.changeFolder("deck"));
    expect(replace).toHaveBeenLastCalledWith(
      "/flashcards?folderId=deck&search=b-tree&filter=archived&pageSize=25",
      { scroll: false },
    );
  });

  it("surfaces a failed page read through query state", async () => {
    fetchManagePageMock.mockRejectedValue(new Error("offline"));
    await renderController();

    await act(async () => {
      controller.setFilter("archived");
    });
    await vi.waitFor(() =>
      expect(controller.managePageQuery.isError).toBe(true),
    );
    expect(controller.managePageQuery.error).toBeInstanceOf(Error);
    expect(fetchManagePageMock).toHaveBeenCalledOnce();
  });

  it("replaces the active dialog and clears it on close", async () => {
    await renderController();

    await act(async () => {
      controller.setDialog({ kind: "create" });
    });
    await act(async () => {
      controller.setDialog({ kind: "bulk-delete" });
    });
    expect(controller.dialog).toEqual({ kind: "bulk-delete" });

    await act(async () => {
      controller.setDialog(null);
    });
    expect(controller.dialog).toBeNull();
  });

  it("selects all matching flashcards across pages and keeps selection when paging", async () => {
    fetchManageSelectionItemsMock.mockResolvedValue([
      { id: "c1", studyLater: false, archived: false },
      { id: "c2", studyLater: true, archived: false },
      { id: "c3", studyLater: false, archived: true },
    ]);
    await renderController();

    await act(async () => {
      await controller.selectAllMatching();
    });

    expect(controller.selectedFlashcardIds).toEqual(["c1", "c2", "c3"]);
    expect(controller.selectedMarksById).toEqual({
      c1: { id: "c1", studyLater: false, archived: false },
      c2: { id: "c2", studyLater: true, archived: false },
      c3: { id: "c3", studyLater: false, archived: true },
    });

    await act(async () => {
      controller.setPageIndex(1);
    });

    expect(controller.selectedFlashcardIds).toEqual(["c1", "c2", "c3"]);
  });

  it("ignores stale select-all responses after clearing selection", async () => {
    let resolveItems: (
      items: Array<{ id: string; studyLater: boolean; archived: boolean }>,
    ) => void = () => {};
    fetchManageSelectionItemsMock.mockReturnValue(
      new Promise((resolve) => {
        resolveItems = resolve;
      }),
    );
    await renderController();

    let pending: Promise<void> = Promise.resolve();
    await act(async () => {
      pending = controller.selectAllMatching();
    });
    expect(controller.isSelectingAllMatching).toBe(true);

    await act(async () => {
      controller.clearSelection();
    });
    expect(controller.isSelectingAllMatching).toBe(false);

    await act(async () => {
      resolveItems([{ id: "c1", studyLater: false, archived: false }]);
      await pending;
    });
    expect(controller.selectedFlashcardIds).toEqual([]);
  });

  it("notifies the user when selecting all matching flashcards fails", async () => {
    fetchManageSelectionItemsMock.mockRejectedValue(new Error("offline"));
    await renderController();

    await act(async () => {
      await controller.selectAllMatching();
    });

    expect(controller.isSelectingAllMatching).toBe(false);
    expect(toastErrorMock).toHaveBeenCalledOnce();
  });
});
