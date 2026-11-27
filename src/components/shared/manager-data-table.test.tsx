import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ManagerDataTable } from "@/components/shared/manager-data-table";
import type { ManagerColumnDef } from "@/components/shared/manager-table-features";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

interface TestRow {
  id: string;
  label: string;
}

const columns: ManagerColumnDef<TestRow>[] = [
  {
    accessorKey: "label",
    header: "Label",
    cell: ({ row }) => row.original.label,
  },
];

const selectionRows: TestRow[] = [
  { id: "row-1", label: "Alpha" },
  { id: "row-2", label: "Beta" },
  { id: "row-3", label: "Gamma" },
];

/** Owns the selection the way a manager page does, so clicks round-trip. */
function SelectionHarness({ rows }: Readonly<{ rows: TestRow[] }>) {
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  return (
    <ManagerDataTable
      data={rows}
      columns={columns}
      emptyLabel="No rows"
      getRowId={(row) => row.id}
      nextLabel="Next"
      onPageIndexChange={() => {}}
      onSelectedRowIdsChange={setSelectedRowIds}
      pageIndex={0}
      pageLabel={(current, total) => `Page ${current} of ${total}`}
      prevLabel="Previous"
      selectedRowIds={selectedRowIds}
      selectionAriaLabel="Select row"
    />
  );
}

function readCheckboxStates(scope: ParentNode, slot: string): string[] {
  return Array.from(
    scope.querySelectorAll(`[data-slot="${slot}"] [role="checkbox"]`),
  ).map((checkbox) => checkbox.getAttribute("aria-checked") ?? "missing");
}

async function clickSelectCell(scope: ParentNode, slot: string, index: number) {
  const selectCell = scope.querySelectorAll(
    `[data-slot="${slot}"] [data-no-row-click]`,
  )[index];

  await act(async () => {
    selectCell?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
  });
}

describe("ManagerDataTable", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    router.push.mockReset();
    vi.restoreAllMocks();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
  });

  it("keeps the empty state in a full-height table container", async () => {
    await act(async () => {
      root.render(
        <div className="h-96">
          <ManagerDataTable
            data={[]}
            columns={columns}
            emptyLabel="No rows"
            getRowId={(row) => row.id}
            nextLabel="Next"
            onPageIndexChange={() => {}}
            pageIndex={0}
            pageLabel={(current, total) => `Page ${current} of ${total}`}
            prevLabel="Previous"
          />
        </div>,
      );
    });

    const tableContainer = container.querySelector(
      '[data-slot="table-container"]',
    );
    const tableBody = container.querySelector('[data-slot="table-body"]');
    const emptyRow = container.querySelector(
      '[data-slot="table-body"] [data-slot="table-row"]',
    );
    const emptyCell = container.querySelector(
      '[data-slot="table-body"] [data-slot="table-cell"]',
    );
    const emptyContent = container.querySelector(
      '[data-slot="table-body"] [data-slot="table-cell"] > div',
    );

    expect(tableContainer?.className).toContain("min-h-full");
    expect(tableBody?.className).toContain("h-full");
    expect(emptyRow?.className).toContain("h-full");
    expect(emptyCell?.className).toContain("h-full");
    expect(emptyContent?.className).toContain("min-h-36");
    expect(emptyContent?.className).toContain("h-full");
  });

  it("toggles selection from the select cell without triggering row navigation", async () => {
    const onSelectedRowIdsChange = vi.fn();

    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          getRowHref={(row) => `/rows/${row.id}`}
          onSelectedRowIdsChange={onSelectedRowIdsChange}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          prevLabel="Previous"
          selectedRowIds={[]}
          selectionAriaLabel="Select row"
        />,
      );
    });

    const selectCellButton = container.querySelector(
      '[data-slot="table-body"] [data-no-row-click]',
    );

    expect(selectCellButton).toBeTruthy();

    await act(async () => {
      selectCellButton?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(onSelectedRowIdsChange).toHaveBeenCalledWith(["row-1"]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("keeps row navigation on regular cells when selection is enabled", async () => {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          getRowHref={(row) => `/rows/${row.id}`}
          onSelectedRowIdsChange={() => {}}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          prevLabel="Previous"
          selectedRowIds={[]}
          selectionAriaLabel="Select row"
        />,
      );
    });

    const labelCell = container.querySelector(
      '[data-slot="table-body"] [data-slot="table-row"] [data-slot="table-cell"]:nth-child(2)',
    );

    expect(labelCell).toBeTruthy();

    await act(async () => {
      labelCell?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      );
    });

    expect(router.push).toHaveBeenCalledWith("/rows/row-1");
  });

  it.each([
    ["Ctrl-click", "click", { ctrlKey: true }],
    ["Cmd-click", "click", { metaKey: true }],
    ["middle-click", "auxclick", { button: 1 }],
  ] as const)("opens the row in a new tab on %s", async (_, type, init) => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await renderNavigableRow();

    await act(async () => {
      readLabelCell()?.dispatchEvent(
        new MouseEvent(type, { bubbles: true, cancelable: true, ...init }),
      );
    });

    expect(open).toHaveBeenCalledWith("/rows/row-1", "_blank", "noopener");
    expect(router.push).not.toHaveBeenCalled();
  });

  it("leaves clicks on a link inside the row to the browser", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={[
            {
              id: "label",
              cell: ({ row }) => (
                <a href={`/rows/${row.original.id}`}>{row.original.label}</a>
              ),
            },
          ]}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          getRowHref={(row) => `/rows/${row.id}`}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          prevLabel="Previous"
        />,
      );
    });
    const link = container.querySelector('[data-slot="table-body"] a');
    const click = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ctrlKey: true,
    });

    // Read after React's handlers, then stop jsdom's unimplemented navigation.
    let preventedByTable = true;
    window.addEventListener(
      "click",
      (event) => {
        preventedByTable = event.defaultPrevented;
        event.preventDefault();
      },
      { once: true },
    );

    await act(async () => {
      link?.dispatchEvent(click);
    });

    expect(preventedByTable).toBe(false);
    expect(open).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  async function renderNavigableRow() {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          getRowHref={(row) => `/rows/${row.id}`}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          prevLabel="Previous"
        />,
      );
    });
  }

  function readLabelCell() {
    return container.querySelector(
      '[data-slot="table-body"] [data-slot="table-row"] [data-slot="table-cell"]',
    );
  }

  it("marks selected rows for action visibility styling", async () => {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          onSelectedRowIdsChange={() => {}}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          prevLabel="Previous"
          selectedRowIds={["row-1"]}
          selectionAriaLabel="Select row"
        />,
      );
    });

    const row = container.querySelector(
      '[data-slot="table-body"] [data-slot="table-row"]',
    );

    expect(row?.getAttribute("data-selected")).toBe("true");
  });

  it("renders page size controls when a page size handler is provided", async () => {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          nextLabel="Next"
          onPageIndexChange={() => {}}
          onPageSizeChange={() => {}}
          pageIndex={0}
          pageLabel={(current, total) => `Page ${current} of ${total}`}
          pageSize={25}
          pageSizeLabel="Rows"
          pageSizeOptions={[10, 25, 50, 100, 250, 500]}
          prevLabel="Previous"
        />,
      );
    });

    const pageSizeTrigger = container.querySelector(
      '[role="combobox"][aria-label="Rows"]',
    );

    expect(container.textContent).toContain("Rows");
    expect(pageSizeTrigger?.textContent).toContain("25");
  });

  // Regression: after the TanStack Table 9 upgrade the checkboxes read
  // selection through stable row/table objects, so React Compiler kept the
  // first render and only the selection count moved.
  it("checks every selected row, not only the first one clicked", async () => {
    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows} />);
    });

    await clickSelectCell(container, "table-body", 0);
    await clickSelectCell(container, "table-body", 1);
    await clickSelectCell(container, "table-body", 2);

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "true",
    ]);

    await clickSelectCell(container, "table-body", 1);

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "false",
      "true",
    ]);
  });

  it("moves the header checkbox through mixed, checked, and unchecked", async () => {
    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows} />);
    });

    await clickSelectCell(container, "table-body", 0);
    expect(readCheckboxStates(container, "table-header")).toEqual(["mixed"]);

    await clickSelectCell(container, "table-header", 0);
    expect(readCheckboxStates(container, "table-header")).toEqual(["true"]);
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "true",
    ]);

    await clickSelectCell(container, "table-header", 0);
    expect(readCheckboxStates(container, "table-header")).toEqual(["false"]);
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "false",
      "false",
      "false",
    ]);
  });

  it("recomputes the header checkbox when the page rows change", async () => {
    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows.slice(0, 1)} />);
    });

    await clickSelectCell(container, "table-body", 0);
    expect(readCheckboxStates(container, "table-header")).toEqual(["true"]);

    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows} />);
    });

    expect(readCheckboxStates(container, "table-header")).toEqual(["mixed"]);
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "false",
      "false",
    ]);
  });
});
