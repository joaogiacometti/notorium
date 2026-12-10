import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RememberLastDocument } from "@/components/documents/remember-last-document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const { rememberLastDocumentMock } = vi.hoisted(() => ({
  rememberLastDocumentMock: vi.fn(),
}));

vi.mock("@/app/actions/last-document", () => ({
  rememberLastDocument: rememberLastDocumentMock,
}));

function setLastDocumentCookie(value: string) {
  // biome-ignore lint/suspicious/noDocumentCookie: test seeds the cookie the Server Action would set.
  document.cookie = `notorium:last-document=${encodeURIComponent(value)}`;
}

describe("RememberLastDocument", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    rememberLastDocumentMock.mockReset().mockResolvedValue(undefined);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it("saves the document when the cookie names another one", async () => {
    setLastDocumentCookie("note:other");

    await act(async () => {
      root.render(<RememberLastDocument kind="note" id="n1" />);
    });

    expect(rememberLastDocumentMock).toHaveBeenCalledWith({
      kind: "note",
      id: "n1",
    });
  });

  it("overwrites a malformed cookie instead of throwing", async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: test seeds a corrupt cookie.
    document.cookie = "notorium:last-document=%E0";

    await act(async () => {
      root.render(<RememberLastDocument kind="note" id="n1" />);
    });

    expect(rememberLastDocumentMock).toHaveBeenCalledWith({
      kind: "note",
      id: "n1",
    });
  });

  it("skips the write when the cookie already names the document", async () => {
    setLastDocumentCookie("file:f1");

    await act(async () => {
      root.render(<RememberLastDocument kind="file" id="f1" />);
    });

    expect(rememberLastDocumentMock).not.toHaveBeenCalled();
  });
});
