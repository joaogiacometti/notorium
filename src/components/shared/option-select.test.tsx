import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OptionSelect } from "@/components/shared/option-select";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

const options = [
  { value: "10", label: "10" },
  { value: "25", label: "25" },
  { value: "50", label: "50" },
] as const;

describe("OptionSelect", () => {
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

  // Regression: a bare SelectValue rendered blank until hydration.
  it("server-renders the chosen option in the trigger", () => {
    const markup = renderToString(
      <OptionSelect
        aria-label="Rows"
        value="25"
        options={options}
        onValueChange={() => {}}
      />,
    );
    const trigger = document.createElement("div");
    trigger.innerHTML = markup;

    expect(
      trigger.querySelector('[role="combobox"][aria-label="Rows"]')
        ?.textContent,
    ).toBe("25");
  });

  it("reports the picked option's value", async () => {
    const onValueChange = vi.fn();
    await act(async () => {
      root.render(
        <OptionSelect
          aria-label="Rows"
          value="25"
          options={options}
          onValueChange={onValueChange}
        />,
      );
    });
    const trigger = container.querySelector<HTMLElement>('[role="combobox"]');

    await act(async () => {
      trigger?.focus();
      trigger?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    const option = Array.from(
      document.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent === "50");
    await act(async () => {
      option?.focus();
      option?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith("50");
  });
});
