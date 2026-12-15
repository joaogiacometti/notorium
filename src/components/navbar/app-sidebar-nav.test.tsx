import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { AppSidebarNav } from "@/components/navbar/app-sidebar-nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
}));

function render(dueFlashcardCount: number) {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(
    <AppSidebarNav
      onOpenSearch={() => {}}
      dueFlashcardCount={dueFlashcardCount}
    />,
  );
  return container;
}

function reviewLink(container: HTMLElement) {
  return Array.from(container.querySelectorAll("a")).find((link) =>
    link.textContent?.startsWith("Review"),
  );
}

describe("AppSidebarNav", () => {
  it("marks Home current on the study home", () => {
    const link = render(0).querySelector('a[aria-current="page"]');
    expect(link?.textContent).toBe("Home");
    expect(link?.getAttribute("href")).toBe("/home");
  });

  it("starts a full review from the Review section with its due count", () => {
    const link = reviewLink(render(10));

    expect(link?.getAttribute("href")).toBe("/review");
    expect(link?.textContent).toBe("Review10 due");
  });

  it("keeps Review without a count when nothing is due", () => {
    const link = reviewLink(render(0));

    expect(link?.getAttribute("href")).toBe("/review");
    expect(link?.textContent).toBe("Review");
  });
});
