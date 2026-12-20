import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type ManagerColumn,
  ManagerDataTable,
} from "@/components/shared/manager-data-table";

const router = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

interface TestRow {
  id: string;
  label: string;
}

const columns: ManagerColumn<TestRow>[] = [
  {
    id: "label",
    cell: (row) => row.label,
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
      onPageIndexChange={() => {}}
      onSelectedRowIdsChange={setSelectedRowIds}
      pageIndex={0}
      selectedRowIds={selectedRowIds}
      selectionAriaLabel="Select row"
    />
  );
}

function PaginatedHarness({ rows }: Readonly<{ rows: TestRow[] }>) {
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedRowIds, setSelectedRowIds] = useState<string[]>([]);

  return (
    <>
      <output data-testid="selected">{selectedRowIds.join(",")}</output>
      <ManagerDataTable
        data={rows}
        columns={columns}
        emptyLabel="No rows"
        getRowId={(row) => row.id}
        onPageIndexChange={setPageIndex}
        onSelectedRowIdsChange={setSelectedRowIds}
        pageIndex={pageIndex}
        pageSize={2}
        selectedRowIds={selectedRowIds}
        selectionAriaLabel="Select row"
      />
    </>
  );
}

function readCheckboxStates(scope: ParentNode, slot: string): string[] {
  return Array.from(
    scope.querySelectorAll(`[data-slot="${slot}"] [role="checkbox"]`),
  ).map((checkbox) => checkbox.getAttribute("aria-checked") ?? "missing");
}

async function clickSelectCell(
  scope: ParentNode,
  slot: string,
  index: number,
  init: MouseEventInit = {},
) {
  const selectCell = scope.querySelectorAll(
    `[data-slot="${slot}"] [data-no-row-click]`,
  )[index];

  await act(async () => {
    selectCell?.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, ...init }),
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

  it("toggles selection from the select cell without triggering row navigation", async () => {
    const onSelectedRowIdsChange = vi.fn();

    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          onPageIndexChange={() => {}}
          getRowHref={(row) => `/rows/${row.id}`}
          onSelectedRowIdsChange={onSelectedRowIdsChange}
          pageIndex={0}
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
          onPageIndexChange={() => {}}
          getRowHref={(row) => `/rows/${row.id}`}
          onSelectedRowIdsChange={() => {}}
          pageIndex={0}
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
              cell: (row) => <a href={`/rows/${row.id}`}>{row.label}</a>,
            },
          ]}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          getRowHref={(row) => `/rows/${row.id}`}
          onPageIndexChange={() => {}}
          pageIndex={0}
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
          onPageIndexChange={() => {}}
          pageIndex={0}
        />,
      );
    });
  }

  function readLabelCell() {
    return container.querySelector(
      '[data-slot="table-body"] [data-slot="table-row"] [data-slot="table-cell"]',
    );
  }

  it("renders without a column header bar or page-size picker", async () => {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          onPageIndexChange={() => {}}
          pageIndex={0}
          pageSize={25}
        />,
      );
    });

    expect(container.querySelector('[data-slot="table-header"]')).toBeNull();
    expect(container.querySelector('[role="combobox"]')).toBeNull();
  });

  it("draws a row's detail line under it, across every column, without opening the row", async () => {
    await act(async () => {
      root.render(
        <ManagerDataTable
          data={selectionRows.slice(0, 2)}
          columns={[...columns, { id: "id", cell: (row) => row.id }]}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          getRowHref={(row) => `/rows/${row.id}`}
          getRowDetail={(row) =>
            row.id === "row-1" ? "Alpha needs a look" : null
          }
          onPageIndexChange={() => {}}
          pageIndex={0}
        />,
      );
    });

    const rows = [...container.querySelectorAll("tbody tr")];
    expect(rows.map((row) => row.textContent)).toEqual([
      "Alpharow-1",
      "Alpha needs a look",
      "Betarow-2",
    ]);

    await act(async () => {
      rows[1]
        ?.querySelector("td")
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("marks the table when any row is selected so checkboxes stay visible during multi-select", async () => {
    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows} />);
    });

    expect(container.querySelector('[data-has-selection="true"]')).toBeNull();

    await clickSelectCell(container, "table-body", 0);
    expect(
      container.querySelector('[data-has-selection="true"]'),
    ).not.toBeNull();

    await clickSelectCell(container, "table-body", 0);
    expect(container.querySelector('[data-has-selection="true"]')).toBeNull();
  });

  // Regression: selection checkboxes must update on every toggle under React Compiler.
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

  it("slices client-paginated rows and preserves off-page selections across pages", async () => {
    await act(async () => {
      root.render(<PaginatedHarness rows={selectionRows} />);
    });

    expect(
      Array.from(
        container.querySelectorAll(
          '[data-slot="table-body"] [data-slot="table-row"]',
        ),
      ).map((row) => row.textContent),
    ).toEqual(["Alpha", "Beta"]);

    await clickSelectCell(container, "table-body", 0);
    expect(
      container.querySelector('[data-testid="selected"]')?.textContent,
    ).toBe("row-1");

    const nextButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Next"]',
    );
    await act(async () => {
      nextButton?.click();
    });

    expect(
      Array.from(
        container.querySelectorAll(
          '[data-slot="table-body"] [data-slot="table-row"]',
        ),
      ).map((row) => row.textContent),
    ).toEqual(["Gamma"]);

    await clickSelectCell(container, "table-body", 0);
    expect(
      container.querySelector('[data-testid="selected"]')?.textContent,
    ).toBe("row-1,row-3");

    // Deselecting page 2 leaves page 1 selected.
    await clickSelectCell(container, "table-body", 0);
    expect(
      container.querySelector('[data-testid="selected"]')?.textContent,
    ).toBe("row-1");
  });

  it("toggles selection once when activating a checkbox directly", async () => {
    const onSelectedRowIdsChange = vi.fn();

    await act(async () => {
      root.render(
        <ManagerDataTable
          data={[{ id: "row-1", label: "Alpha" }]}
          columns={columns}
          emptyLabel="No rows"
          getRowId={(row) => row.id}
          getRowHref={(row) => `/rows/${row.id}`}
          onPageIndexChange={() => {}}
          onSelectedRowIdsChange={onSelectedRowIdsChange}
          pageIndex={0}
          selectedRowIds={[]}
          selectionAriaLabel="Select row"
        />,
      );
    });

    const checkbox = container.querySelector<HTMLButtonElement>(
      '[data-slot="table-body"] [role="checkbox"]',
    );

    await act(async () => {
      checkbox?.click();
    });

    expect(onSelectedRowIdsChange).toHaveBeenCalledTimes(1);
    expect(onSelectedRowIdsChange).toHaveBeenCalledWith(["row-1"]);
    expect(router.push).not.toHaveBeenCalled();
  });

  it("selects and deselects ranges with Shift+Click in either direction", async () => {
    const fourRows: TestRow[] = [
      { id: "row-1", label: "Alpha" },
      { id: "row-2", label: "Beta" },
      { id: "row-3", label: "Gamma" },
      { id: "row-4", label: "Delta" },
    ];

    await act(async () => {
      root.render(<SelectionHarness rows={fourRows} />);
    });

    await clickSelectCell(container, "table-body", 0);
    await clickSelectCell(container, "table-body", 2, { shiftKey: true });

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "true",
      "false",
    ]);

    // Shift+Clicking a checked row deselects the range back to the anchor.
    await clickSelectCell(container, "table-body", 1, { shiftKey: true });

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "false",
      "false",
      "false",
    ]);

    // Selecting upward from the bottom row spans all rows between them.
    await clickSelectCell(container, "table-body", 3);
    await clickSelectCell(container, "table-body", 1, { shiftKey: true });

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "true",
      "true",
    ]);
  });

  it("does not span a Shift+Click range after selection is cleared", async () => {
    await act(async () => {
      root.render(<SelectionHarness rows={selectionRows} />);
    });

    await clickSelectCell(container, "table-body", 0);
    await clickSelectCell(container, "table-body", 0);
    await clickSelectCell(container, "table-body", 2, { shiftKey: true });

    expect(readCheckboxStates(container, "table-body")).toEqual([
      "false",
      "false",
      "true",
    ]);
  });

  it("clears active row selection on Escape, but yields to overlays and inputs", async () => {
    await act(async () => {
      root.render(
        <>
          <input aria-label="Search rows" />
          <SelectionHarness rows={selectionRows} />
        </>,
      );
    });

    await clickSelectCell(container, "table-body", 0);
    await clickSelectCell(container, "table-body", 1);
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "false",
    ]);

    // Escape in an input leaves table selection intact.
    const search = container.querySelector<HTMLInputElement>(
      'input[aria-label="Search rows"]',
    );
    await act(async () => {
      search?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "true",
      "true",
      "false",
    ]);

    // Escape while an overlay is open leaves table selection intact.
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("data-state", "open");
    document.body.append(dialog);
    try {
      await act(async () => {
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "Escape",
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      expect(readCheckboxStates(container, "table-body")).toEqual([
        "true",
        "true",
        "false",
      ]);
    } finally {
      dialog.remove();
    }

    // Otherwise Escape clears the row selection.
    await act(async () => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Escape",
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(readCheckboxStates(container, "table-body")).toEqual([
      "false",
      "false",
      "false",
    ]);
  });
});
