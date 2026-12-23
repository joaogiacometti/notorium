import type { Editor } from "@tiptap/react";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AssistantAnswerChoices } from "@/components/assistant/assistant-answer-choices";
import { TiptapEditor } from "@/components/shared/tiptap-editor";
import { TiptapRenderer } from "@/components/shared/tiptap-renderer";
import type { RichTextDocument } from "@/lib/editor/document";
import { FakeClipboard } from "@/test/fake-clipboard";

type ReactActEnvironmentGlobal = typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean;
};

function codeDocument(language: string | null, code = "a = 1") {
  return {
    version: 1,
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Before" }] },
      {
        type: "codeBlock",
        attrs: { language },
        content: [{ type: "text", text: code }],
      },
    ],
  } satisfies RichTextDocument;
}

describe("code block header", () => {
  let container: HTMLDivElement;
  let root: Root;
  let clipboard: FakeClipboard;

  beforeEach(() => {
    (globalThis as ReactActEnvironmentGlobal).IS_REACT_ACT_ENVIRONMENT = true;
    // Focusing scrolls the cursor into view; jsdom has no Range layout.
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
    Range.prototype.getBoundingClientRect = () => new DOMRect();
    clipboard = new FakeClipboard().install();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.replaceChildren();
    Reflect.deleteProperty(Range.prototype, "getClientRects");
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect");
    clipboard.uninstall();
  });

  // Tiptap moves focus in an animation frame.
  async function settle() {
    await act(async () => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve, 0)),
      );
    });
  }

  async function render(view: ReactNode) {
    await act(async () => root.render(view));
    await settle();
  }

  async function renderEditor(value: RichTextDocument) {
    let editor: Editor | null = null;
    const onChange = vi.fn<(value: RichTextDocument) => void>();
    await render(
      <TiptapEditor
        value={value}
        onChange={onChange}
        onEditorReady={(ready) => {
          editor = ready;
        }}
      />,
    );
    const ready = editor as Editor | null;
    if (!ready) throw new Error("The editor did not start.");
    // jsdom only focuses contenteditable elements that have a tabindex.
    ready.view.dom.tabIndex = 0;
    return { editor: ready, onChange };
  }

  async function placeCursor(editor: Editor, text: string) {
    editor.state.doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes(text))
        editor.chain().setTextSelection(pos).focus().run();
    });
    await settle();
  }

  function buttonNamed(name: RegExp) {
    return Array.from(document.querySelectorAll("button")).find((button) =>
      name.test(button.getAttribute("aria-label") ?? ""),
    );
  }

  async function press(target: Element | undefined, key: string, alt = false) {
    await act(async () => {
      target?.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          altKey: alt,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await settle();
  }

  function options() {
    return Array.from(document.querySelectorAll('[role="option"]'));
  }

  async function choose(label: string) {
    await act(async () => {
      options()
        .find((option) => option.textContent === label)
        ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await settle();
  }

  function savedLanguage(editor: Editor) {
    return editor.getJSON().content?.[1]?.attrs?.language;
  }

  it("always names the language, and offers controls only in the block", async () => {
    const { editor } = await renderEditor(codeDocument("csharp"));

    await placeCursor(editor, "Before");
    expect(container.textContent).toContain("C#");
    expect(buttonNamed(/language/i)).toBeUndefined();
    expect(buttonNamed(/copy/i)).toBeUndefined();

    await placeCursor(editor, "a = 1");
    expect(buttonNamed(/language: c#/i)).toBeDefined();
    expect(buttonNamed(/copy/i)).toBeDefined();
  });

  it("changes the language from the keyboard and returns to the code", async () => {
    const { editor, onChange } = await renderEditor(codeDocument("plaintext"));
    await placeCursor(editor, "a = 1");

    await press(editor.view.dom, "Enter", true);
    expect(document.activeElement?.getAttribute("placeholder")).toMatch(
      /search/i,
    );
    await choose("Python");

    expect(savedLanguage(editor)).toBe("python");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(options()).toEqual([]);
    expect(document.activeElement).toBe(editor.view.dom);
    expect(buttonNamed(/language: python/i)).toBeDefined();
  });

  it("closes the list with Escape without changing anything", async () => {
    const { editor, onChange } = await renderEditor(codeDocument("python"));
    await placeCursor(editor, "a = 1");
    await press(editor.view.dom, "Enter", true);

    await press(document.activeElement ?? undefined, "Escape");

    expect(options()).toEqual([]);
    expect(document.activeElement).toBe(editor.view.dom);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("leaves the document alone when the current language is chosen", async () => {
    const { editor, onChange } = await renderEditor(codeDocument("python"));
    await placeCursor(editor, "a = 1");
    await press(editor.view.dom, "Enter", true);

    await choose("Python");

    expect(options()).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the list open when the document changes elsewhere", async () => {
    const { editor } = await renderEditor(codeDocument("python"));
    await placeCursor(editor, "a = 1");
    await press(editor.view.dom, "Enter", true);

    await act(async () => {
      editor.view.dispatch(editor.state.tr.insertText("New ", 1));
    });
    await settle();

    expect(options()).not.toEqual([]);
    expect(document.activeElement?.getAttribute("placeholder")).toMatch(
      /search/i,
    );
  });

  // Chrome drops the `<code>` element along with its last character.
  it.each(["javascript", "mermaid"])(
    "keeps what is typed after a %s block is emptied",
    async (language) => {
      const { editor } = await renderEditor(codeDocument(language, "a"));
      await placeCursor(editor, "a");
      const pre = editor.view.dom.querySelector("pre");

      await act(async () => pre?.replaceChildren(document.createElement("br")));
      await settle();
      expect(editor.getJSON().content?.[1]?.content).toBeUndefined();

      editor.commands.insertContent("xyz");
      expect(editor.view.dom.querySelector("pre code")?.textContent).toBe(
        "xyz",
      );
    },
  );

  it("copies only the code", async () => {
    await render(<TiptapRenderer content={codeDocument("python", "x\ny")} />);

    await act(async () => buttonNamed(/copy/i)?.click());

    expect(clipboard.writes).toEqual([{ via: "writeText", text: "x\ny" }]);
    expect(container.querySelector('[role="status"]')?.textContent).toMatch(
      /copied/i,
    );
  });

  it("offers no copying on an answer button, which a press would send", async () => {
    await render(
      <AssistantAnswerChoices
        question="Which one runs?"
        options={["This one:\n```js\nx\n```", "Neither"]}
        disabled={false}
        onAnswer={async () => true}
      />,
    );
    await act(async () => {
      await vi.waitFor(() =>
        expect(container.querySelector("pre")?.textContent).toBe("x"),
      );
    });

    expect(buttonNamed(/copy/i)).toBeUndefined();
  });

  it("names the language when reading, without a way to change it", async () => {
    await render(<TiptapRenderer content={codeDocument("python")} />);

    expect(container.textContent).toContain("Python");
    expect(buttonNamed(/language/i)).toBeUndefined();
  });

  it.each(["plaintext", null])(
    "offers only copying when reading plain text (%s)",
    async (language) => {
      await render(<TiptapRenderer content={codeDocument(language)} />);

      expect(container.textContent).not.toContain("Plain text");
      expect(buttonNamed(/copy/i)).toBeDefined();
    },
  );
});
