import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSidebarCollapsed } from "@/components/shared/use-sidebar-collapsed";

const { setSidebarCollapsedMock } = vi.hoisted(() => ({
  setSidebarCollapsedMock: vi.fn(),
}));

vi.mock("@/app/actions/sidebar", () => ({
  setSidebarCollapsed: setSidebarCollapsedMock,
}));

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function SidebarToggle() {
  const { collapsed, setCollapsed } = useSidebarCollapsed(false);
  return (
    <button type="button" onClick={() => setCollapsed(!collapsed)}>
      {collapsed ? "Expand" : "Collapse"}
    </button>
  );
}

describe("useSidebarCollapsed", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    setSidebarCollapsedMock.mockReset();
  });

  // Site data can be blocked; the cookie alone carries the choice to the next load.
  it("saves the choice to the cookie when local storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    act(() => root.render(<SidebarToggle />));

    act(() => container.querySelector("button")?.click());

    expect(container.textContent).toBe("Expand");
    expect(setSidebarCollapsedMock).toHaveBeenCalledWith(true);
  });
});
