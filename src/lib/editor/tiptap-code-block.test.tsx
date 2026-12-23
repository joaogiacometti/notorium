import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { RichTextDocument } from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { documentFromMarkdown } from "@/lib/editor/document-markdown";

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
