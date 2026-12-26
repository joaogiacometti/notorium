import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { documentFromJSON, type RichTextDocument } from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { documentToHtml } from "@/lib/editor/document-html";
import {
  documentFromMarkdown,
  documentToMarkdown,
} from "@/lib/editor/document-markdown";

describe("code block languages", () => {
  let editor: Editor;

  beforeEach(() => {
    editor = new Editor({
      element: document.createElement("div"),
      extensions: buildDocumentExtensions({ editable: true }),
    });
  });

  afterEach(() => editor.destroy());

  function firstBlock({ content }: Pick<RichTextDocument, "content">) {
    return { type: content[0]?.type, language: content[0]?.attrs?.language };
  }

  function editorBlock() {
    return firstBlock({ content: editor.getJSON().content ?? [] });
  }

  // Types the way ProseMirror reports it, so typing rules run.
  function type(text: string) {
    for (const character of text) {
      const { from, to } = editor.state.selection;
      const handled = editor.view.someProp("handleTextInput", (handle) =>
        handle(editor.view, from, to, character, () => editor.state.tr),
      );
      if (!handled) editor.view.dispatch(editor.state.tr.insertText(character));
    }
  }

  function paste(data: Record<string, string>) {
    const event = { clipboardData: { getData: (key: string) => data[key] } };
    return editor.view.someProp("handlePaste", (handle) =>
      handle(
        editor.view,
        event as unknown as ClipboardEvent,
        editor.state.doc.slice(0, 0),
      ),
    );
  }

  it.each([
    ["```c++ ", "cpp"],
    ["```C# ", "csharp"],
    ["~~~python ", "python"],
    ["``` ", "plaintext"],
  ])("typing %s starts a %s block", (typed, language) => {
    type(typed);

    expect(editorBlock()).toEqual({ type: "codeBlock", language });
  });

  it("saves code from VS Code under the usual language name", () => {
    paste({
      "text/plain": "const a = <b />;\r\n",
      "vscode-editor-data": JSON.stringify({ mode: "typescriptreact" }),
    });

    expect(editorBlock()).toEqual({
      type: "codeBlock",
      language: "typescript",
    });
    expect(editor.getText()).toContain("const a = <b />;\n");
  });

  it("saves pasted and Markdown code under the usual language name", () => {
    editor.commands.setContent(
      '<pre><code class="language-sh">ls</code></pre>',
    );

    expect(editorBlock().language).toBe("bash");
    expect(
      firstBlock(documentFromMarkdown("```js title=a.js\nx\n```")).language,
    ).toBe("javascript");
    expect(firstBlock(documentFromMarkdown("```\nx\n```")).language).toBe(
      "plaintext",
    );
  });

  it("does not rename languages already saved in a document", () => {
    editor.commands.setContent({
      type: "doc",
      content: [{ type: "codeBlock", attrs: { language: "js" } }],
    });

    expect(editorBlock().language).toBe("js");
  });
});

describe("code spell checking", () => {
  let editor: Editor | undefined;

  afterEach(() => {
    editor?.destroy();
    editor = undefined;
  });

  const fakeHeader = () => ({
    element: document.createElement("div"),
    update: () => {},
    destroy: () => {},
  });

  function startEditor(
    content: RichTextDocument,
    options: Parameters<typeof buildDocumentExtensions>[0] = { editable: true },
  ) {
    editor = new Editor({
      element: document.createElement("div"),
      extensions: buildDocumentExtensions(options),
      content,
    });
    return editor;
  }

  function spellcheck(selector?: string) {
    const target = selector
      ? editor?.view.dom.querySelector(selector)
      : editor?.view.dom;
    return target?.getAttribute("spellcheck") ?? null;
  }

  it.each(["csharp", "plaintext", null, "mermaid"])(
    "turns off spell checking in %s code blocks while keeping it on around them",
    (language) => {
      startEditor(
        {
          version: 1,
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "Before" }] },
            {
              type: "codeBlock",
              attrs: { language },
              content: [{ type: "text", text: 'Console.WriteLine("abcdefg")' }],
            },
          ],
        },
        { editable: true, codeBlockHeader: fakeHeader },
      );

      expect(spellcheck()).toBeNull();
      expect(spellcheck("p")).toBeNull();
      expect(spellcheck("pre")).toBe("false");
    },
  );

  it("turns off spell checking in code blocks even without a header", () => {
    startEditor(
      documentFromMarkdown('```csharp\nConsole.WriteLine("abcdefg")\n```'),
    );

    expect(spellcheck("pre")).toBe("false");
  });

  it("turns off spell checking in inline code while keeping surrounding text checked", () => {
    startEditor(documentFromMarkdown("Call `WriteLine` in a sentence."));

    expect(spellcheck()).toBeNull();
    expect(spellcheck("p")).toBeNull();
    expect(spellcheck("code")).toBe("false");
  });

  it("turns off spell checking when inline code is added while editing", () => {
    const active = startEditor(documentFromMarkdown("WriteLine"));
    active.chain().selectAll().setCode().run();

    expect(spellcheck("code")).toBe("false");
  });

  it("keeps spellcheck out of saved documents, Markdown, and copied HTML", () => {
    const active = startEditor(
      documentFromMarkdown(
        'Call `WriteLine` here.\n\n```csharp\nConsole.WriteLine("abcdefg")\n```',
      ),
      { editable: true, codeBlockHeader: fakeHeader },
    );

    const saved = documentFromJSON(active.getJSON());
    active.commands.selectAll();
    const clipboard: Record<string, string> = {};
    const event = Object.assign(
      new Event("copy", { bubbles: true, cancelable: true }),
      {
        clipboardData: {
          clearData: () => {},
          setData: (type: string, value: string) => {
            clipboard[type] = value;
          },
        },
      },
    );
    active.view.dom.dispatchEvent(event);

    expect(JSON.stringify(saved)).not.toContain("spellcheck");
    expect(documentToMarkdown(saved)).not.toContain("spellcheck");
    expect(documentToHtml(saved)).not.toContain("spellcheck");
    expect(clipboard["text/html"]).toContain("<code>WriteLine</code>");
    expect(clipboard["text/html"]).toContain("Console.WriteLine");
    expect(clipboard["text/html"]).not.toContain("spellcheck");
  });
});
