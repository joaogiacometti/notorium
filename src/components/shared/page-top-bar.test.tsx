import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageTopBar } from "@/components/shared/page-top-bar";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode;
    href: string;
  }) => <a href={href}>{children}</a>,
}));

describe("PageTopBar", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.clearAllMocks();
  });

  async function renderBar() {
    await act(async () => {
      root.render(
        <PageTopBar
          breadcrumb={{
            parent: {
              label: "Flashcards",
              href: "/flashcards",
              icon: "flashcards",
            },
            current: { label: "Biology::Cells" },
          }}
        />,
      );
    });
  }

  it("renders crumbs that share a label without duplicate keys", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    await act(async () => {
      root.render(
        <PageTopBar
          breadcrumb={{
            parent: { label: "Prolog", icon: "folder" },
            current: { label: "Prolog" },
          }}
        />,
      );
    });

    expect(container.textContent).toBe("PrologProlog");
    const messages = consoleError.mock.calls.map((call) => call.join(" "));
    expect(messages.filter((message) => message.includes("same key"))).toEqual(
      [],
    );
    consoleError.mockRestore();
  });

  it("links the parent crumb to its href", async () => {
    await renderBar();

    const links = Array.from(container.querySelectorAll("a"));
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/flashcards",
    ]);
  });

  it("renders the current crumb as the page h1, marked aria-current", async () => {
    await renderBar();

    const current = container.querySelector('[aria-current="page"]');
    expect(current?.textContent).toContain("Biology::Cells");
    expect(current?.tagName).toBe("H1");
  });

  it("omits an h1 and aria-current when showing only parent context", async () => {
    await act(async () => {
      root.render(
        <PageTopBar
          breadcrumb={{ parent: { label: "Biology", icon: "folder" } }}
          actions={<button type="button">Actions</button>}
        />,
      );
    });

    const nav = container.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav?.textContent).toBe("Biology");
    expect(container.querySelector("h1")).toBeNull();
    expect(container.querySelector('[aria-current="page"]')).toBeNull();
    expect(container.textContent).toContain("Actions");
  });

  it("reveals the parent folder and full title in a popover when tapped on narrow screens", async () => {
    const matchMedia = vi.fn().mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    vi.stubGlobal("matchMedia", matchMedia);
    try {
      await act(async () => {
        root.render(
          <PageTopBar
            breadcrumb={{
              parent: { label: "classics", icon: "folder" },
              current: {
                label: "On the Origin of Species by Means of Natural Selection",
              },
            }}
          />,
        );
      });

      const trigger = container.querySelector<HTMLButtonElement>("h1 button");
      expect(trigger).toBeTruthy();

      await act(async () => {
        trigger?.click();
      });

      const popover = document.querySelector('[data-slot="popover-content"]');
      expect(popover?.textContent).toContain("classics");
      expect(popover?.textContent).toContain(
        "On the Origin of Species by Means of Natural Selection",
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("returns to plain text when a truncated title widens enough to fit", async () => {
    let overflow = true;
    const observers = new Set<() => void>();
    class FakeResizeObserver {
      constructor(private readonly callback: () => void) {}
      observe(element: Element) {
        Object.defineProperty(element, "scrollWidth", {
          configurable: true,
          get: () => (overflow ? 300 : 120),
        });
        Object.defineProperty(element, "clientWidth", {
          configurable: true,
          get: () => 120,
        });
        observers.add(this.callback);
        this.callback();
      }
      disconnect() {
        observers.delete(this.callback);
      }
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    try {
      await act(async () => {
        root.render(
          <PageTopBar
            breadcrumb={{ current: { label: "Long document title" } }}
          />,
        );
      });
      expect(container.querySelector("h1 button")).toBeTruthy();

      overflow = false;
      await act(async () => {
        for (const callback of observers) callback();
      });
      expect(container.querySelector("h1 button")).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("exposes the trail under a Breadcrumb nav landmark", async () => {
    await renderBar();

    const nav = container.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav?.textContent).toContain("Flashcards");
    expect(nav?.textContent).toContain("Biology::Cells");
  });
});
