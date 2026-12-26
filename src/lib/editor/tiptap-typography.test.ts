// @vitest-environment jsdom

import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { EditorTypography } from "@/lib/editor/tiptap-typography";

function withEditor<T>(run: (editor: Editor) => T, content = "<p></p>"): T {
  const editor = new Editor({
    extensions: [
      ...buildDocumentExtensions({ editable: true }),
      EditorTypography,
    ],
    content,
  });
  try {
    return run(editor);
  } finally {
    editor.destroy();
  }
}

function typeText(editor: Editor, text: string) {
  for (const char of text) {
    const { from, to } = editor.state.selection;
    const deflt = () => editor.state.tr.insertText(char, from, to);
    const handled = editor.view.someProp("handleTextInput", (fn) =>
      fn(editor.view, from, to, char, deflt),
    );
    if (!handled) {
      editor.view.dispatch(deflt());
    }
  }
}

describe("EditorTypography", () => {
  it("keeps typed inline formulas exact without autocorrect replacements", () => {
    for (const latex of [
      "f(c)+1",
      "P(r)",
      "x^2+1",
      "f'(x)",
      "x != y",
      "`a (c)",
    ]) {
      withEditor((editor) => {
        typeText(editor, `$$${latex}$$`);
        const mathNode = editor.state.doc.firstChild?.firstChild;
        expect(mathNode?.type.name).toBe("inlineMath");
        expect(mathNode?.attrs.latex).toBe(latex);
      });
    }
  });

  it("keeps typed inline code exact without autocorrect replacements", () => {
    for (const code of ["a != b", "i--", 'f(c) = "x"']) {
      withEditor((editor) => {
        typeText(editor, `\`${code}\``);
        expect(editor.getHTML()).toBe(`<p><code>${code}</code></p>`);
      });
    }
  });

  it("still applies autocorrect in normal text and around prices", () => {
    withEditor((editor) => {
      typeText(editor, "a (c) b != c -- d");
      expect(editor.getText()).toBe("a © b ≠ c — d");
    });

    withEditor((editor) => {
      typeText(editor, "costs $5 (c)");
      expect(editor.getText()).toBe("costs $5 ©");
    });
  });

  it("resumes autocorrect on the same line after a closed formula or code span", () => {
    withEditor((editor) => {
      typeText(editor, "$$f(c)+1$$ and (c) != --");
      expect(editor.getHTML()).toBe(
        '<p><span data-latex="f(c)+1" data-type="inline-math"></span> and © ≠ —</p>',
      );
    });

    withEditor((editor) => {
      typeText(editor, "`a != b` and (c) --");
      expect(editor.getHTML()).toBe("<p><code>a != b</code> and © —</p>");
    });

    withEditor((editor) => {
      typeText(editor, "`$$` and (c)");
      expect(editor.getHTML()).toBe("<p><code>$$</code> and ©</p>");
    });
  });

  it("does not join dollars across nodes or bleed an unclosed delimiter past a hard break", () => {
    withEditor((editor) => {
      typeText(editor, "$`x`$5 (c)");
      expect(editor.getHTML()).toBe("<p>$<code>x</code>$5 ©</p>");
    });

    withEditor((editor) => {
      typeText(editor, "$$unclosed");
      editor.commands.setHardBreak();
      typeText(editor, "(c)");
      expect(editor.getHTML()).toBe("<p>$$unclosed<br>©</p>");
    });
  });
});
