import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type AssistantWorkspace,
  AssistantWorkspaceContext,
} from "@/components/assistant/assistant-workspace-context";
import { PdfDetail } from "@/components/pdfs/pdf-detail";
import type { ReaderChrome } from "@/components/reader/reader-chrome";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/app/actions/notes", () => ({
  deleteNote: vi.fn(),
  editNote: vi.fn(),
}));

vi.mock("@/app/actions/files", () => ({
  deleteFile: vi.fn(),
  renameFile: vi.fn(),
}));

const shownReader = vi.hoisted(() => ({
  chrome: null as ReaderChrome | null,
}));

vi.mock("@/components/pdfs/lazy-pdf-reader", () => ({
  LazyPdfReader: ({ chrome }: { chrome: ReaderChrome }) => {
    shownReader.chrome = chrome;
    return <div data-testid="pdf-reader" />;
  },
}));

/** A screen whose width the test changes, as turning a phone would. */
class FakeScreenWidth {
  private readonly lists = new Set<{
    query: string;
    notify: () => void;
  }>();

  constructor(private widthRem: number) {}

  matchMedia = (query: string): MediaQueryList => {
    const maxRem = Number(/max-width:\s*([\d.]+)rem/.exec(query)?.[1]);
    const entry = { query, notify: () => {} };
    const screen = this;
    return {
      get matches() {
        return screen.widthRem <= maxRem;
      },
      media: query,
      onchange: null,
      addEventListener(
        _type: string,
        listener: EventListenerOrEventListenerObject | null,
      ) {
        if (typeof listener !== "function") return;
        entry.notify = () => listener(new Event("change"));
        screen.lists.add(entry);
      },
      removeEventListener() {
        screen.lists.delete(entry);
      },
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    };
  };

  resize(widthRem: number) {
    this.widthRem = widthRem;
    for (const list of this.lists) list.notify();
  }
}

const pdf = {
  id: "pdf-1",
  title: "Cell biology",
  folderId: "folder-1",
  fileName: "cell-biology.pdf",
  blobPathname: "pdfs/user-1/cell-biology.pdf",
  lastPage: 1,
};

/** Workspace fake that records which elements host the assistant panel. */
function createWorkspaceFake() {
  const hosts: HTMLElement[] = [];
  const workspace = {
    open: false,
    setOpen: vi.fn(),
    registerHost: (host: HTMLElement) => {
      hosts.push(host);
      return () => {
        hosts.splice(hosts.indexOf(host), 1);
      };
    },
    registerInlineLauncher: () => () => {},
  } as unknown as AssistantWorkspace;
  return { hosts, workspace };
}

function clickButton(container: HTMLElement, label: string) {
  container
    .querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
    ?.click();
}

describe("PdfDetail", () => {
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
  });

  it("renders the file title once in the top bar on desktop and phone, and once in zen mode", async () => {
    const screen = new FakeScreenWidth(60);
    vi.stubGlobal("matchMedia", screen.matchMedia);
    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={new QueryClient()}>
            <PdfDetail pdf={pdf} folderName="Folder 1" />
          </QueryClientProvider>,
        );
      });

      expect(container.querySelectorAll("h1")).toHaveLength(1);
      expect(container.querySelector("h1")?.textContent).toBe(pdf.title);
      expect(
        container.querySelector('button[aria-label="Enter zen mode"]'),
      ).toBeTruthy();

      await act(async () => clickButton(container, "Enter zen mode"));
      expect(container.querySelectorAll("h1")).toHaveLength(1);
      expect(container.querySelector("h1")?.textContent).toBe(pdf.title);
      await act(async () => clickButton(container, "Exit zen mode"));

      await act(async () => screen.resize(24));
      expect(container.querySelectorAll("h1")).toHaveLength(1);
      expect(container.querySelector("h1")?.textContent).toBe(pdf.title);
      expect(
        container.querySelector('nav[aria-label="Breadcrumb"]'),
      ).toBeNull();
      expect(
        container.querySelector('button[aria-label="Enter zen mode"]'),
      ).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("hosts the assistant inside zen mode so asking still reaches it", async () => {
    const { hosts, workspace } = createWorkspaceFake();
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <AssistantWorkspaceContext.Provider value={workspace}>
            <PdfDetail pdf={pdf} folderName="Folder 1" />
          </AssistantWorkspaceContext.Provider>
        </QueryClientProvider>,
      );
    });

    expect(hosts).toHaveLength(0);

    await act(async () => clickButton(container, "Enter zen mode"));

    expect(hosts).toHaveLength(1);
    expect(container.contains(hosts[0] ?? null)).toBe(true);
    expect(
      container.querySelector('button[aria-label="Open assistant"]'),
    ).toBeTruthy();

    await act(async () => clickButton(container, "Exit zen mode"));

    expect(hosts).toHaveLength(0);
  });

  it("shows the reading bars again when they start floating anew", async () => {
    const screen = new FakeScreenWidth(24);
    vi.stubGlobal("matchMedia", screen.matchMedia);
    try {
      await act(async () => {
        root.render(
          <QueryClientProvider client={new QueryClient()}>
            <PdfDetail pdf={pdf} folderName="Folder 1" />
          </QueryClientProvider>,
        );
      });
      expect(shownReader.chrome?.floating).toBe(true);
      await act(async () => shownReader.chrome?.onHiddenChange(true));
      expect(shownReader.chrome?.hidden).toBe(true);

      await act(async () => screen.resize(60));
      expect(shownReader.chrome?.floating).toBe(false);
      await act(async () => screen.resize(24));

      expect(shownReader.chrome?.floating).toBe(true);
      expect(shownReader.chrome?.hidden).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
