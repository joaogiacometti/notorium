import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FolderText } from "@/components/shared/folder-text";

const SOFT_HYPHEN = "\u00ad";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

describe("FolderText", () => {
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
  });

  it("lets long folder names break at soft hyphens without changing the name", async () => {
    await act(async () => {
      root.render(<FolderText value={"a".repeat(80)} />);
    });

    const folderName = container.querySelector("span");

    expect(folderName?.textContent).toContain(SOFT_HYPHEN);
    expect(folderName?.textContent?.replaceAll(SOFT_HYPHEN, "")).toBe(
      "a".repeat(80),
    );
    expect(folderName?.title).toBe("");
  });
});
