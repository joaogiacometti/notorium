// @vitest-environment jsdom

import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vitest";
import { modelMarkdownToDocument } from "@/lib/ai/model-markdown";
import { buildMathExtensions } from "@/lib/editor/tiptap-math-extensions";
import { MATH_KATEX_OPTIONS } from "@/lib/math/katex";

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

function pastePlainText(editor: Editor, text: string) {
  editor.view.dispatch(
    editor.state.tr.insertText(text).setMeta("uiEvent", "paste"),
  );
}

function withMathEditor<T>(
  run: (editor: Editor) => T,
  content: string | ReturnType<typeof modelMarkdownToDocument> = "<p></p>",
): T {
  const editor = new Editor({
    extensions: [StarterKit, ...buildMathExtensions()],
    content,
  });
  try {
    return run(editor);
  } finally {
    editor.destroy();
  }
}

function roundTrip(html: string): string {
  return withMathEditor((editor) => editor.getHTML(), html);
}

describe("buildMathExtensions", () => {
  it("renders numeric answer choices through the real editor math extension", () => {
    withMathEditor((editor) => {
      const math = editor.view.dom.querySelector(".katex");
      expect(math).not.toBeNull();
      expect(math?.textContent).toContain("6");
      expect(editor.view.dom.textContent).not.toContain("$6$");
    }, modelMarkdownToDocument("B) $6$"));
  });
  it("returns inline and block math nodes", () => {
    const names = buildMathExtensions().map((extension) => extension.name);
    expect(names).toEqual(["inlineMath", "blockMath"]);
  });

  it("applies the shared KaTeX safety options to every node", () => {
    for (const extension of buildMathExtensions()) {
      expect(extension.options.katexOptions).toEqual(MATH_KATEX_OPTIONS);
    }
  });

  it("disables KaTeX trust to block injection vectors", () => {
    expect(MATH_KATEX_OPTIONS.trust).toBe(false);
    expect(MATH_KATEX_OPTIONS.throwOnError).toBe(false);
  });

  it("creates inline math when typing $$...$$ and keeps block input disabled", () => {
    withMathEditor((editor) => {
      typeText(editor, "Area $$x^2$$");
      expect(editor.getHTML()).toBe(
        '<p>Area <span data-latex="x^2" data-type="inline-math"></span></p>',
      );

      editor.commands.setContent("<p></p>");
      typeText(editor, "$$$x^2$$$");
      expect(editor.getHTML()).not.toContain('data-type="block-math"');
    });
  });

  it("keeps typed prices as literal text even with multiple single dollars", () => {
    for (const price of [
      "from $20 to $30",
      "costs $5 and $x$ too",
      "$20-$30",
      "$5/$10",
      "US$20 and US$30",
    ]) {
      withMathEditor((editor) => {
        typeText(editor, price);
        expect(editor.getText()).toBe(price);
        expect(editor.getHTML()).not.toContain("inline-math");
      });
    }

    withMathEditor((editor) => {
      typeText(editor, "costs $5 and $$x^2$$");
      expect(editor.getHTML()).toBe(
        '<p>costs $5 and <span data-latex="x^2" data-type="inline-math"></span></p>',
      );
    });
  });

  it("converts pasted $...$ to inline math and $$...$$ to block math while keeping pasted prices as text", () => {
    withMathEditor((editor) => {
      pastePlainText(editor, "Value $x^2$ here");
      expect(editor.getHTML()).toBe(
        '<p>Value <span data-latex="x^2" data-type="inline-math"></span> here</p>',
      );
    });

    withMathEditor((editor) => {
      pastePlainText(editor, "$$x^2$$");
      expect(editor.getHTML()).toContain('data-type="block-math"');
      expect(editor.getHTML()).toContain('data-latex="x^2"');
    });

    withMathEditor((editor) => {
      pastePlainText(editor, "costs $5 and $x$ too");
      expect(editor.getHTML()).toBe(
        '<p>costs $5 and <span data-latex="x" data-type="inline-math"></span> too</p>',
      );
    });

    for (const price of [
      "from $20 to $30",
      "$20-$30",
      "$5/$10",
      "US$20 and US$30",
    ]) {
      withMathEditor((editor) => {
        pastePlainText(editor, price);
        expect(editor.getText()).toBe(price);
        expect(editor.getHTML()).not.toContain("inline-math");
        expect(editor.getHTML()).not.toContain("block-math");
      });
    }
  });

  it("round-trips stored inline math through the live schema", () => {
    const html = roundTrip(
      '<p>Area <span data-type="inline-math" data-latex="A = \\pi r^2"></span></p>',
    );
    expect(html).toContain('data-type="inline-math"');
    expect(html).toContain('data-latex="A = \\pi r^2"');
  });

  it("round-trips stored block math through the live schema", () => {
    const html = roundTrip(
      '<div data-type="block-math" data-latex="F = ma"></div>',
    );
    expect(html).toContain('data-type="block-math"');
    expect(html).toContain('data-latex="F = ma"');
  });

  it("inserts a block equation over a range (the /math save path)", () => {
    const editor = new Editor({
      extensions: [StarterKit, ...buildMathExtensions()],
      content: "<p>/math</p>",
    });
    editor
      .chain()
      .insertContentAt(
        { from: 0, to: editor.state.doc.content.size },
        { type: "blockMath", attrs: { latex: "E = mc^2" } },
      )
      .run();
    const html = editor.getHTML();
    editor.destroy();

    expect(html).toContain('data-type="block-math"');
    expect(html).toContain('data-latex="E = mc^2"');
    expect(html).not.toContain("/math");
  });

  it("updates an existing equation's LaTeX (the edit save path)", () => {
    const editor = new Editor({
      extensions: [StarterKit, ...buildMathExtensions()],
      content: '<p><span data-type="inline-math" data-latex="x"></span></p>',
    });
    let mathPos = -1;
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "inlineMath") mathPos = pos;
    });
    editor.chain().updateInlineMath({ latex: "y", pos: mathPos }).run();
    const html = editor.getHTML();
    editor.destroy();

    expect(html).toContain('data-latex="y"');
    expect(html).not.toContain('data-latex="x"');
  });

  it("wires the click handler only when onClickMath is provided", () => {
    const withClick = buildMathExtensions({ onClickMath: () => {} });
    const withoutClick = buildMathExtensions();

    expect(
      withClick.every((extension) => extension.options.onClick !== undefined),
    ).toBe(true);
    expect(
      withoutClick.every(
        (extension) => extension.options.onClick === undefined,
      ),
    ).toBe(true);
  });
});
