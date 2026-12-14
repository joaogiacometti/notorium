import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SearchInput } from "@/components/shared/search-input";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function ControlledSearch() {
  const [value, setValue] = useState("b-tree");
  return (
    <SearchInput
      aria-label="Search"
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onClear={() => setValue("")}
    />
  );
}

describe("SearchInput", () => {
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

  // Regression: the clear button unmounts once the field empties, which
  // dropped keyboard focus to the page body.
  it("keeps focus in the field after clearing", async () => {
    await act(async () => {
      root.render(<ControlledSearch />);
    });

    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('button[aria-label="Clear search"]')
        ?.click();
    });

    const input = container.querySelector("input");
    expect(input?.value).toBe("");
    expect(document.activeElement).toBe(input);
    expect(container.querySelector('button[aria-label="Clear search"]')).toBe(
      null,
    );
  });
});
