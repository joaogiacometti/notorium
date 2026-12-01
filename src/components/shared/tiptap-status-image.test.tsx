import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TiptapRenderer } from "@/components/shared/tiptap-renderer";
import { testDocument } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const IMAGE_SRC = "/api/attachments/blob?pathname=user-1%2Fdiagram.webp";
const content = testDocument(
  `<p>Connects two use cases.</p><img src="${IMAGE_SRC}" alt="Use case diagram">`,
);

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
});

async function renderDocument() {
  await act(async () => {
    root.render(<TiptapRenderer content={content} />);
  });
  // Node views mount after the editor's content is set.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function image() {
  const element = container.querySelector("img");
  if (!element) throw new Error("The document image is not rendered.");
  return element;
}

function isImageShown() {
  return !image().hidden;
}

function statusText() {
  return container.querySelector('[role="status"]')?.textContent ?? null;
}

async function finish(event: "load" | "error") {
  await act(async () => {
    image().dispatchEvent(new Event(event));
  });
}

describe("read-only document images", () => {
  it("hold their place until the image loads", async () => {
    await renderDocument();

    expect(statusText()).toBe("Loading image…");
    expect(isImageShown()).toBe(false);
    expect(image().getAttribute("src")).toBe(IMAGE_SRC);

    await finish("load");

    expect(statusText()).toBeNull();
    expect(isImageShown()).toBe(true);
    expect(image().alt).toBe("Use case diagram");
  });

  it("say when the image fails and request it again on retry", async () => {
    await renderDocument();
    await finish("error");

    expect(statusText()).toContain("Couldn't load this image.");
    expect(isImageShown()).toBe(false);
    const failedRequest = image();

    await act(async () => {
      Array.from(container.querySelectorAll("button"))
        .find((button) => button.textContent === "Retry")
        ?.click();
    });

    expect(statusText()).toBe("Loading image…");
    expect(image()).not.toBe(failedRequest);

    await finish("load");

    expect(statusText()).toBeNull();
    expect(isImageShown()).toBe(true);
  });

  it("show an image the browser already has without a placeholder", async () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
      true,
    );
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(
      640,
    );

    await renderDocument();

    expect(statusText()).toBeNull();
    expect(isImageShown()).toBe(true);
  });
});
