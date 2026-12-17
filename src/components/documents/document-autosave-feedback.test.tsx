import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DocumentAutosaveFeedback } from "@/components/documents/document-autosave-feedback";

it("shows saving, saved, invalid, and retry states cleanly and stays hidden when idle", async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  const root = createRoot(container);
  const retry = vi.fn();
  await act(async () =>
    root.render(
      <DocumentAutosaveFeedback
        isSaving={false}
        isSaved={false}
        hasError={false}
        isInvalid={false}
        retry={retry}
      />,
    ),
  );
  expect(container.textContent).toBe("");
  await act(async () =>
    root.render(
      <DocumentAutosaveFeedback
        isSaving
        isSaved={false}
        hasError={false}
        isInvalid={false}
        retry={retry}
      />,
    ),
  );
  expect(container.querySelector('[role="status"]')?.textContent).toBe(
    "Saving changes",
  );
  expect(container.querySelector("button")).toBeNull();
  await act(async () =>
    root.render(
      <DocumentAutosaveFeedback
        isSaving={false}
        isSaved
        hasError={false}
        isInvalid={false}
        retry={retry}
      />,
    ),
  );
  expect(container.querySelector('[role="status"]')?.textContent).toBe("Saved");
  expect(container.querySelector("button")).toBeNull();
  await act(async () =>
    root.render(
      <DocumentAutosaveFeedback
        isSaving={false}
        isSaved={false}
        hasError
        isInvalid={false}
        retry={retry}
      />,
    ),
  );
  expect(container.querySelector("button")?.textContent).toBe("Retry");
  await act(async () => container.querySelector("button")?.click());
  expect(retry).toHaveBeenCalledOnce();
  await act(async () =>
    root.render(
      <DocumentAutosaveFeedback
        isSaving={false}
        isSaved={false}
        hasError={false}
        isInvalid
        retry={retry}
      />,
    ),
  );
  expect(container.querySelector('[role="status"]')?.textContent).toBe(
    "Not saved",
  );
  expect(container.querySelector("button")).toBeNull();
  await act(async () => root.unmount());
});
