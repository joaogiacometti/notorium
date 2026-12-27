import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useForm } from "react-hook-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFlashcardDialogState } from "@/components/flashcards/dialogs/use-flashcard-dialog-state";
import { QueryProvider } from "@/components/shared/query-provider";
import type { FlashcardFormValues } from "@/features/flashcards/validation";
import type { MutationResult } from "@/lib/server/server-action-errors";
import { testDocument, testDocumentHtml } from "@/test/document";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

vi.mock("sonner", () => ({
  toast: {
    error: vi.fn(),
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

const chatEdits = vi.hoisted(() => ({ pending: false }));
vi.mock("@/components/assistant/assistant-workspace-context", () => ({
  useAssistantWorkspace: () => ({ pending: chatEdits.pending ? {} : null }),
}));
const addEventListenerSpy = vi.spyOn(window, "addEventListener");
const removeEventListenerSpy = vi.spyOn(window, "removeEventListener");

interface HarnessProps {
  mode?: "create" | "edit";
  open: boolean;
  values: FlashcardFormValues;
  onOpenChange?: (open: boolean) => void;
  onSubmitAction?: (values: FlashcardFormValues) => Promise<MutationResult>;
  getSuccessValues?: (
    values: FlashcardFormValues,
    options: { keepFrontAfterSubmit: boolean; keepBackAfterSubmit: boolean },
  ) => FlashcardFormValues;
}

function DialogProbe({
  mode = "create",
  open,
  values,
  onOpenChange = () => {},
  onSubmitAction = async () => ({ success: true }),
  getSuccessValues = (currentValues) => currentValues,
}: Readonly<HarnessProps>) {
  const form = useForm<FlashcardFormValues>({
    defaultValues: values,
  });
  const dialog = useFlashcardDialogState({
    mode,
    open,
    onOpenChange,
    values,
    form,
    onSubmitAction,
    getSuccessValues: (currentValues, options) =>
      getSuccessValues(currentValues, options),
    closeOnSuccess: false,
  });
  const currentValues = form.watch();

  return (
    <div>
      <output data-testid="front">
        {testDocumentHtml(currentValues.front)}
      </output>
      <output data-testid="back">{testDocumentHtml(currentValues.back)}</output>
      <output data-testid="type">{currentValues.type}</output>
      <output data-testid="folderId">{currentValues.folderId}</output>
      <output data-testid="duplicate">
        {dialog.isDuplicateFront ? "true" : "false"}
      </output>
      <output data-testid="saved">{dialog.isSaved ? "true" : "false"}</output>
      <output data-testid="discard">
        {dialog.discardDialogOpen ? "true" : "false"}
      </output>
      <button
        type="button"
        data-testid="edit-front"
        onClick={() =>
          form.setValue("front", testDocument("<p>Revised front</p>"), {
            shouldDirty: true,
          })
        }
      />
      <button
        type="button"
        data-testid="submit"
        onClick={() => dialog.handleSubmit(form.getValues())}
      />
      <button
        type="button"
        data-testid="close"
        onClick={() => void dialog.handleOpenChange(false)}
      />
      <button
        type="button"
        data-testid="choose-cloze"
        onClick={() => dialog.handleTypeChange("cloze")}
      />
      <button
        type="button"
        data-testid="keep-editing"
        onClick={dialog.handleKeepEditing}
      />
      <button
        type="button"
        data-testid="confirm-discard"
        onClick={dialog.handleDiscardChanges}
      />
      <button
        type="button"
        data-testid="keep-front-on"
        onClick={() => dialog.setKeepFrontAfterSubmit(true)}
      />
      <button
        type="button"
        data-testid="keep-back-on"
        onClick={() => dialog.setKeepBackAfterSubmit(true)}
      />
    </div>
  );
}

function TestHarness(props: Readonly<HarnessProps>) {
  return (
    <QueryProvider>
      <DialogProbe {...props} />
    </QueryProvider>
  );
}

function getByTestId(container: HTMLElement, testId: string) {
  const element = container.querySelector(`[data-testid="${testId}"]`);

  if (!(element instanceof HTMLElement)) {
    throw new TypeError(`Element not found: ${testId}`);
  }

  return element;
}

describe("useFlashcardDialogState", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    chatEdits.pending = false;
    addEventListenerSpy.mockClear();
    removeEventListenerSpy.mockClear();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = false;
    vi.useRealTimers();
  });

  it("syncs incoming values while the dialog stays open", async () => {
    await act(async () => {
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front A</p>"),
            back: testDocument("<p>Back A</p>"),
          }}
        />,
      );
    });

    await act(async () => {
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-2",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front B</p>"),
            back: testDocument("<p>Back B</p>"),
          }}
        />,
      );
    });

    expect(getByTestId(container, "folderId").textContent).toBe("deck-2");
    expect(getByTestId(container, "front").textContent).toBe("<p>Front B</p>");
    expect(getByTestId(container, "back").textContent).toBe("<p>Back B</p>");
  });

  it.each(["create", "edit"] as const)(
    "submits %s immediately after editing the front",
    async (mode) => {
      const onSubmitAction = vi.fn().mockResolvedValue({ success: true });
      await act(async () =>
        root.render(
          <TestHarness
            mode={mode}
            open
            values={{
              folderId: "deck-1",
              type: "basic",
              occlusion: null,
              front: testDocument("<p>Front</p>"),
              back: testDocument("<p>Back</p>"),
            }}
            onSubmitAction={onSubmitAction}
          />,
        ),
      );
      await act(async () => getByTestId(container, "edit-front").click());
      await act(async () => getByTestId(container, "submit").click());
      expect(onSubmitAction).toHaveBeenCalledWith({
        folderId: "deck-1",
        type: "basic",
        occlusion: null,
        front: testDocument("<p>Revised front</p>"),
        back: testDocument("<p>Back</p>"),
      });
    },
  );

  it.each(["create", "edit"] as const)(
    "preserves a rejected %s draft and clears the error before retrying an edited front",
    async (mode) => {
      const onSubmitAction = vi
        .fn()
        .mockResolvedValueOnce({
          success: false,
          errorCode: "flashcards.duplicateFront",
        })
        .mockResolvedValueOnce({ success: true });
      await act(async () =>
        root.render(
          <TestHarness
            mode={mode}
            open
            values={{
              folderId: "deck-1",
              type: "basic",
              occlusion: null,
              front: testDocument("<p>Front</p>"),
              back: testDocument("<p>Back</p>"),
            }}
            onSubmitAction={onSubmitAction}
          />,
        ),
      );
      await act(async () => getByTestId(container, "submit").click());
      expect(getByTestId(container, "duplicate").textContent).toBe("true");
      expect(getByTestId(container, "front").textContent).toBe("<p>Front</p>");
      expect(getByTestId(container, "back").textContent).toBe("<p>Back</p>");
      expect(getByTestId(container, "folderId").textContent).toBe("deck-1");
      await act(async () => getByTestId(container, "edit-front").click());
      expect(getByTestId(container, "duplicate").textContent).toBe("false");
      await act(async () => getByTestId(container, "submit").click());
      expect(onSubmitAction).toHaveBeenCalledTimes(2);
      expect(getByTestId(container, "duplicate").textContent).toBe("false");
    },
  );

  it.each([true, false])(
    "waits for the save result before closing a draft (success: %s)",
    async (success) => {
      const save = Promise.withResolvers<MutationResult>();
      const onOpenChange = vi.fn();
      await act(async () =>
        root.render(
          <TestHarness
            open
            values={{
              folderId: "deck-1",
              type: "basic",
              occlusion: null,
              front: testDocument(""),
              back: testDocument("<p>Back</p>"),
            }}
            onSubmitAction={() => save.promise}
            onOpenChange={onOpenChange}
          />,
        ),
      );
      await act(async () => getByTestId(container, "edit-front").click());
      await act(async () => getByTestId(container, "submit").click());
      await act(async () => getByTestId(container, "close").click());
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(getByTestId(container, "discard").textContent).toBe("false");

      await act(async () =>
        save.resolve(
          success
            ? { success: true }
            : { success: false, errorCode: "flashcards.duplicateFront" },
        ),
      );
      if (success) {
        expect(onOpenChange).toHaveBeenCalledWith(false);
        return;
      }
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(getByTestId(container, "duplicate").textContent).toBe("true");
      expect(getByTestId(container, "front").textContent).toBe(
        "<p>Revised front</p>",
      );
      expect(getByTestId(container, "back").textContent).toBe("<p>Back</p>");
      await act(async () => getByTestId(container, "close").click());
      expect(getByTestId(container, "discard").textContent).toBe("true");
    },
  );

  it("lets a kept front submit again and reports the save-time conflict", async () => {
    const onSubmitAction = vi
      .fn()
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({
        success: false,
        errorCode: "flashcards.duplicateFront",
      });
    await act(async () =>
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front</p>"),
            back: testDocument("<p>Back</p>"),
          }}
          onSubmitAction={onSubmitAction}
        />,
      ),
    );
    await act(async () => getByTestId(container, "submit").click());
    expect(getByTestId(container, "duplicate").textContent).toBe("false");
    expect(getByTestId(container, "saved").textContent).toBe("true");
    await act(async () => getByTestId(container, "submit").click());
    expect(onSubmitAction).toHaveBeenCalledTimes(2);
    expect(getByTestId(container, "duplicate").textContent).toBe("true");
    expect(getByTestId(container, "saved").textContent).toBe("false");
  });

  it("clears front and back after submit when both pins are off", async () => {
    await act(async () => {
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front A</p>"),
            back: testDocument("<p>Back A</p>"),
          }}
          getSuccessValues={(currentValues, options) => ({
            ...currentValues,
            front: options.keepFrontAfterSubmit
              ? currentValues.front
              : testDocument(""),
            back: options.keepBackAfterSubmit
              ? currentValues.back
              : testDocument(""),
          })}
        />,
      );
    });

    await act(async () => {
      getByTestId(container, "submit").click();
    });

    expect(getByTestId(container, "front").textContent).toBe("");
    expect(getByTestId(container, "back").textContent).toBe("");
  });

  it("keeps only front after submit when front pin is on", async () => {
    await act(async () => {
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front A</p>"),
            back: testDocument("<p>Back A</p>"),
          }}
          getSuccessValues={(currentValues, options) => ({
            ...currentValues,
            front: options.keepFrontAfterSubmit
              ? currentValues.front
              : testDocument(""),
            back: options.keepBackAfterSubmit
              ? currentValues.back
              : testDocument(""),
          })}
        />,
      );
    });

    await act(async () => {
      getByTestId(container, "keep-front-on").click();
    });

    await act(async () => {
      getByTestId(container, "submit").click();
    });

    expect(getByTestId(container, "front").textContent).toBe("<p>Front A</p>");
    expect(getByTestId(container, "back").textContent).toBe("");
  });

  it("keeps only back after submit when back pin is on", async () => {
    await act(async () => {
      root.render(
        <TestHarness
          open
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front A</p>"),
            back: testDocument("<p>Back A</p>"),
          }}
          getSuccessValues={(currentValues, options) => ({
            ...currentValues,
            front: options.keepFrontAfterSubmit
              ? currentValues.front
              : testDocument(""),
            back: options.keepBackAfterSubmit
              ? currentValues.back
              : testDocument(""),
          })}
        />,
      );
    });

    await act(async () => {
      getByTestId(container, "keep-back-on").click();
    });

    await act(async () => {
      getByTestId(container, "submit").click();
    });

    expect(getByTestId(container, "front").textContent).toBe("");
    expect(getByTestId(container, "back").textContent).toBe("<p>Back A</p>");
  });

  describe("choosing another card type", () => {
    const empty = {
      folderId: "deck-1",
      type: "basic" as const,
      occlusion: null,
      front: testDocument(""),
      back: testDocument(""),
    };
    const click = (testId: string) =>
      act(async () => getByTestId(container, testId).click());
    const shown = () =>
      Object.fromEntries(
        ["type", "front", "folderId", "discard"].map((testId) => [
          testId,
          getByTestId(container, testId).textContent,
        ]),
      );

    it("switches right away while nothing is written", async () => {
      await act(async () => root.render(<TestHarness open values={empty} />));

      await click("choose-cloze");

      expect(shown()).toMatchObject({ type: "cloze", discard: "false" });
    });

    it("asks before discarding a draft, and keeps it unless told to", async () => {
      const onOpenChange = vi.fn();
      const draft = {
        type: "basic",
        front: "<p>Revised front</p>",
        folderId: "deck-1",
      };
      await act(async () =>
        root.render(
          <TestHarness open values={empty} onOpenChange={onOpenChange} />,
        ),
      );
      await click("edit-front");

      await click("choose-cloze");
      expect(shown()).toEqual({ ...draft, discard: "true" });
      await click("keep-editing");
      expect(shown()).toEqual({ ...draft, discard: "false" });

      await click("choose-cloze");
      await click("confirm-discard");
      expect(shown()).toEqual({
        type: "cloze",
        front: "",
        folderId: "deck-1",
        discard: "false",
      });
      expect(onOpenChange).not.toHaveBeenCalled();
    });
  });

  it("blocks saving and registers beforeunload while chat edits await review", async () => {
    chatEdits.pending = true;
    const onSubmitAction = vi.fn();
    await act(async () =>
      root.render(
        <TestHarness
          open
          mode="edit"
          onSubmitAction={onSubmitAction}
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front</p>"),
            back: testDocument("<p>Back</p>"),
          }}
        />,
      ),
    );
    await act(async () => getByTestId(container, "submit").click());
    expect(onSubmitAction).not.toHaveBeenCalled();
    expect(addEventListenerSpy).toHaveBeenCalledWith(
      "beforeunload",
      expect.any(Function),
    );
  });

  it("does not show discard confirmation after successful edit save", async () => {
    const onOpenChange = vi.fn();
    const onSubmitAction = vi.fn().mockResolvedValue({ success: true });

    await act(async () => {
      root.render(
        <TestHarness
          mode="edit"
          open
          onOpenChange={onOpenChange}
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Front A</p>"),
            back: testDocument("<p>Back A</p>"),
          }}
          onSubmitAction={onSubmitAction}
          getSuccessValues={(currentValues) => currentValues}
        />,
      );
    });

    await act(async () => {
      getByTestId(container, "submit").click();
    });

    await act(async () => {
      getByTestId(container, "close").click();
    });

    expect(getByTestId(container, "discard").textContent).toBe("false");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes a create dialog opened on a draft without asking until the draft is edited", async () => {
    const onOpenChange = vi.fn();
    await act(async () => {
      root.render(
        <TestHarness
          open
          onOpenChange={onOpenChange}
          values={{
            folderId: "deck-1",
            type: "basic",
            occlusion: null,
            front: testDocument("<p>Drafted front</p>"),
            back: testDocument("<p>Drafted back</p>"),
          }}
        />,
      );
    });

    await act(async () => getByTestId(container, "close").click());
    expect(getByTestId(container, "discard").textContent).toBe("false");
    expect(onOpenChange).toHaveBeenCalledWith(false);

    await act(async () => getByTestId(container, "edit-front").click());
    await act(async () => getByTestId(container, "close").click());
    expect(getByTestId(container, "discard").textContent).toBe("true");
  });
});
