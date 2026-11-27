import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AssistantComposer } from "@/components/assistant/assistant-composer";

/** Records submissions and controls whether preflight accepts the message. */
class FakeMessageSubmission {
  readonly messages: string[] = [];
  resets = 0;
  bypasses = 0;
  reset = (): void => {
    this.resets += 1;
  };
  bypass = (): void => {
    this.bypasses += 1;
  };
  constructor(private readonly accepted: boolean) {}
  send = async (message: string): Promise<boolean> => {
    this.messages.push(message);
    return this.accepted;
  };
}

describe("assistant composer", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false });
  });

  it.each([true, false])(
    "preserves the message when preflight declines it (accepted=%s)",
    async (accepted) => {
      const submission = await renderComposer(false, accepted);
      const textarea = container.querySelector("textarea");
      expect(document.activeElement).toBe(textarea);
      await typeDraft("Improve this card");
      await act(async () =>
        container
          .querySelector("form")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true }),
          ),
      );
      expect(submission.messages).toEqual(["Improve this card"]);
      expect(textarea?.value).toBe(accepted ? "" : "Improve this card");
    },
  );

  async function renderComposer(
    busy = false,
    accepted = true,
    chat: { chatEmpty?: boolean; bypassActive?: boolean } = {},
  ): Promise<FakeMessageSubmission> {
    const submission = new FakeMessageSubmission(accepted);
    await act(async () =>
      root.render(
        <AssistantComposer
          busy={busy}
          onSend={submission.send}
          onStop={() => {}}
          onNewChat={submission.reset}
          onBypass={submission.bypass}
          chatEmpty={chat.chatEmpty}
          bypassActive={chat.bypassActive}
          focusRequest={1}
        />,
      ),
    );
    return submission;
  }

  async function typeDraft(text: string): Promise<void> {
    await act(async () => {
      const textarea = container.querySelector("textarea");
      Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set?.call(textarea, text);
      textarea?.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  async function pressKey(
    key: string,
    options: KeyboardEventInit = {},
  ): Promise<KeyboardEvent> {
    const event = new KeyboardEvent("keydown", {
      key,
      bubbles: true,
      cancelable: true,
      ...options,
    });
    await act(async () => {
      container.querySelector("textarea")?.dispatchEvent(event);
    });
    return event;
  }

  it("takes focus again each time focus is requested", async () => {
    const composer = (focusRequest: number) => (
      <AssistantComposer
        busy={false}
        onSend={async () => true}
        onStop={() => {}}
        onNewChat={() => {}}
        focusRequest={focusRequest}
      />
    );
    await act(async () => root.render(composer(1)));
    const textarea = container.querySelector("textarea");
    expect(document.activeElement).toBe(textarea);
    await act(async () => textarea?.blur());
    await act(async () => root.render(composer(2)));
    expect(document.activeElement).toBe(textarea);
  });

  it.each(["/", "/n", "/ne", "/new"])(
    "offers and executes %s with Enter",
    async (draft) => {
      const submission = await renderComposer();
      await typeDraft(draft);
      const option = container.querySelector('[role="option"]');
      expect(option?.textContent).toContain("New chat");
      expect(option?.getAttribute("aria-selected")).toBe("true");
      expect(
        container.querySelector('[role="listbox"]')?.getAttribute("aria-label"),
      ).toBe("Assistant commands");
      expect(
        container
          .querySelector("textarea")
          ?.getAttribute("aria-activedescendant"),
      ).toBe(option?.id);
      expect(
        container.querySelector("textarea")?.getAttribute("aria-controls"),
      ).toBe(container.querySelector('[role="listbox"]')?.id);
      await pressKey("ArrowDown");
      await pressKey("ArrowUp");
      await pressKey("Enter");
      expect(submission.resets).toBe(1);
      expect(submission.messages).toEqual([]);
      expect(container.querySelector("textarea")?.value).toBe("");
      expect(document.activeElement).toBe(container.querySelector("textarea"));
      expect(container.querySelector('[role="listbox"]')).toBeNull();
    },
  );

  it("lists both commands for a bare slash and moves the highlight with arrows", async () => {
    await renderComposer();
    await typeDraft("/");
    const optionTexts = () =>
      [...container.querySelectorAll('[role="option"]')].map(
        (option) => option.textContent,
      );
    const selected = () =>
      container.querySelector('[role="option"][aria-selected="true"]');
    expect(optionTexts()).toEqual([
      expect.stringContaining("New chat"),
      expect.stringContaining("Skip learning support"),
    ]);
    await pressKey("ArrowDown");
    expect(selected()?.textContent).toContain("Skip learning support");
    expect(
      container
        .querySelector("textarea")
        ?.getAttribute("aria-activedescendant"),
    ).toBe(selected()?.id);
    await pressKey("ArrowDown");
    expect(selected()?.textContent).toContain("New chat");
    await pressKey("ArrowUp");
    expect(selected()?.textContent).toContain("Skip learning support");
  });

  it.each(["/b", "/bypass"])(
    "turns learning support off with %s and Enter, sending nothing in an empty chat",
    async (draft) => {
      const submission = await renderComposer();
      await typeDraft(draft);
      const options = container.querySelectorAll('[role="option"]');
      expect(options).toHaveLength(1);
      expect(options[0]?.textContent).toContain("Skip learning support");
      await pressKey("Enter");
      const textarea = container.querySelector("textarea");
      expect(submission.bypasses).toBe(1);
      expect(submission.messages).toEqual([]);
      expect(textarea?.value).toBe("");
      expect(document.activeElement).toBe(textarea);
    },
  );

  it("turns learning support off when the command is clicked", async () => {
    const submission = await renderComposer();
    await typeDraft("/");
    await act(async () => {
      [...container.querySelectorAll<HTMLElement>('[role="option"]')]
        .find((option) => option.textContent?.includes("Skip learning support"))
        ?.click();
    });
    expect(submission.bypasses).toBe(1);
    expect(submission.messages).toEqual([]);
  });

  it("sends the request following /bypass without the command", async () => {
    const submission = await renderComposer();
    await typeDraft("/bypass summarize this note");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await pressKey("Enter");
    expect(submission.bypasses).toBe(1);
    expect(submission.messages).toEqual(["summarize this note"]);
    expect(container.querySelector("textarea")?.value).toBe("");
  });

  it("asks for the earlier request to be carried out by a bare /bypass mid-chat", async () => {
    const submission = await renderComposer(false, true, { chatEmpty: false });
    await typeDraft("/bypass");
    await pressKey("Enter");
    expect(submission.bypasses).toBe(1);
    expect(submission.messages).toEqual(["/bypass"]);
  });

  it("does not spend a reply on /bypass when it is already on", async () => {
    const submission = await renderComposer(false, true, {
      chatEmpty: false,
      bypassActive: true,
    });
    await typeDraft("/bypass");
    await pressKey("Enter");
    expect(submission.messages).toEqual([]);
    expect(container.querySelector("textarea")?.value).toBe("");
  });

  it("keeps a /bypass request in the composer while a reply is running", async () => {
    const submission = await renderComposer(true, true, { chatEmpty: false });
    await typeDraft("/bypass summarize this note");
    await pressKey("Enter");
    expect(submission.bypasses).toBe(0);
    expect(submission.messages).toEqual([]);
    expect(container.querySelector("textarea")?.value).toBe(
      "/bypass summarize this note",
    );
  });

  it("turns learning support off without sending while a reply is running", async () => {
    const submission = await renderComposer(true, true, { chatEmpty: false });
    await typeDraft("/bypass");
    await pressKey("Enter");
    expect(submission.bypasses).toBe(1);
    expect(submission.messages).toEqual([]);
  });

  it("keeps a /bypass request when preflight declines it", async () => {
    const submission = await renderComposer(false, false);
    await typeDraft("/bypass summarize this note");
    await pressKey("Enter");
    expect(submission.messages).toEqual(["summarize this note"]);
    expect(container.querySelector("textarea")?.value).toBe(
      "/bypass summarize this note",
    );
  });

  it.each([false, true])(
    "resets on exact trimmed form submission even when busy=%s",
    async (busy) => {
      const submission = await renderComposer(busy);
      await typeDraft("  /new\n");
      await act(async () => {
        container
          .querySelector("form")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true }),
          );
      });
      expect(submission.resets).toBe(1);
      expect(submission.messages).toEqual([]);
      expect(container.querySelector("textarea")?.value).toBe("");
    },
  );

  it("executes a clicked command while busy", async () => {
    const submission = await renderComposer(true);
    await typeDraft("/n");
    await act(async () => {
      container.querySelector<HTMLElement>('[role="option"]')?.click();
    });
    expect(submission.resets).toBe(1);
    expect(submission.messages).toEqual([]);
    expect(document.activeElement).toBe(container.querySelector("textarea"));
  });

  it("dismisses with Escape without bubbling or losing the draft, but still submits exact /new", async () => {
    const submission = await renderComposer();
    await typeDraft("/new");
    let escaped = false;
    document.addEventListener(
      "keydown",
      () => {
        escaped = true;
      },
      { once: true },
    );
    await pressKey("Escape");
    expect(escaped).toBe(false);
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    expect(container.querySelector("textarea")?.value).toBe("/new");
    await pressKey("Enter");
    expect(submission.resets).toBe(1);
  });

  it.each([
    "/NEW",
    "/new topic",
    "Explain /new",
    "Explain\n/new",
    "`/new`",
    "/unknown",
  ])("sends %s as ordinary text", async (draft) => {
    const submission = await renderComposer();
    await typeDraft(draft);
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await pressKey("Enter");
    expect(submission.resets).toBe(0);
    expect(submission.messages).toEqual([draft]);
  });

  it("preserves Shift+Enter and IME Enter without executing a command", async () => {
    const submission = await renderComposer();
    await typeDraft("/new");
    expect((await pressKey("Enter", { shiftKey: true })).defaultPrevented).toBe(
      false,
    );
    expect(
      (await pressKey("Enter", { isComposing: true })).defaultPrevented,
    ).toBe(false);
    expect(submission.resets).toBe(0);
    expect(submission.messages).toEqual([]);
  });

  it("reopens the menu after editing a dismissed draft without executing a partial command", async () => {
    const submission = await renderComposer();
    await typeDraft("/n");
    await pressKey("Escape");
    await pressKey("Enter");
    expect(submission.messages).toEqual(["/n"]);
    await typeDraft("/ne");
    expect(container.querySelector('[role="listbox"]')).not.toBeNull();
  });

  it("removes suggestions when a matching prefix becomes ordinary text", async () => {
    const submission = await renderComposer();
    await typeDraft("/new");
    expect(container.querySelector('[role="option"]')).not.toBeNull();
    await typeDraft("/new topic");
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await pressKey("Enter");
    expect(submission.resets).toBe(0);
    expect(submission.messages).toEqual(["/new topic"]);
  });

  it("keeps ordinary messages blocked during a reply", async () => {
    const submission = await renderComposer(true);
    await typeDraft("/unknown");
    await pressKey("Enter");
    expect(submission.resets).toBe(0);
    expect(submission.messages).toEqual([]);
    expect(container.querySelector("textarea")?.value).toBe("/unknown");
  });
});
