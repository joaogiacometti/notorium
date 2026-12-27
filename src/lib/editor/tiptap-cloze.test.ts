// @vitest-environment jsdom

import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/config/limits";
import { documentFromJSON } from "@/lib/editor/document";
import { buildDocumentExtensions } from "@/lib/editor/document-extensions";
import { documentToMarkdown } from "@/lib/editor/document-markdown";

let editor: Editor;

function openEditor(
  content: string,
  cloze: { lastNumber: number } | null = { lastNumber: 0 },
) {
  editor = new Editor({
    extensions: buildDocumentExtensions({
      editable: true,
      cloze: cloze ?? undefined,
    }),
    content,
  });
}

function select(text: string, collapse = false) {
  editor.state.doc.descendants((node, position) => {
    const index = node.text?.indexOf(text) ?? -1;
    if (index < 0) return;
    const from = position + index;
    editor.commands.setTextSelection(
      collapse ? from + 1 : { from, to: from + text.length },
    );
  });
}

/** Text that arrives in one piece, as dictation sends it. */
function insertAtOnce(text: string) {
  const { from, to } = editor.state.selection;
  const insert = () => editor.state.tr.insertText(text, from, to);
  const handled = editor.view.someProp("handleTextInput", (handle) =>
    handle(editor.view, from, to, text, insert),
  );
  if (!handled) editor.view.dispatch(insert());
}

function typeText(text: string) {
  for (const char of text) insertAtOnce(char);
}

/** jsdom has no ClipboardEvent for `pasteHTML` to make. */
function pasteHtml(html: string) {
  editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
}

/** The text with its blanks in braces. */
function written(): string {
  return documentToMarkdown(documentFromJSON(editor.getJSON()));
}

afterEach(() => editor.destroy());

describe("hiding words", () => {
  it("numbers each new blank after the last", () => {
    openEditor("<p>Paris is in France</p>");

    select("Paris");
    editor.commands.toggleCloze();
    select("France");
    editor.commands.toggleCloze();

    expect(written()).toBe("{{c1::Paris}} is in {{c2::France}}");
  });

  it("never gives a removed blank's number to a new one", () => {
    openEditor("<p>Paris is in France</p>");
    select("Paris");
    editor.commands.toggleCloze();
    editor.commands.toggleCloze();

    select("France");
    editor.commands.toggleCloze();

    expect(written()).toBe("Paris is in {{c2::France}}");
  });

  it("never gives the number of a blank removed in an earlier edit", () => {
    openEditor('<p><span data-cloze="1">Paris</span> is in France</p>', {
      lastNumber: 3,
    });

    select("France");
    editor.commands.toggleCloze();

    expect(written()).toBe("{{c1::Paris}} is in {{c4::France}}");
  });

  it("hides the word at the cursor, or the selection without outer spaces", () => {
    openEditor("<p>the café opens late</p>");

    select("café", true);
    editor.commands.toggleCloze();
    select(" late");
    editor.commands.toggleCloze();

    expect(written()).toBe("the {{c1::café}} opens {{c2::late}}");
  });

  it("keeps an answer that is partly bold as one blank", () => {
    openEditor("<p>a <strong>b</strong> c</p>");

    editor.commands.selectAll();
    editor.commands.toggleCloze();

    expect(written()).toBe("{{c1::a **b** c}}");
  });

  it("shows a blank again from anywhere inside it", () => {
    openEditor("<p>a <strong>big</strong> c</p>");
    editor.commands.selectAll();
    editor.commands.toggleCloze();

    select("big", true);
    editor.commands.toggleCloze();

    expect(written()).toBe("a **big** c");
  });

  it("does nothing on empty text, in code blocks, or past the limit", () => {
    openEditor("<p></p>");
    expect(editor.commands.toggleCloze()).toBe(false);
    editor.commands.setContent("<pre><code>word</code></pre>");
    select("word");
    expect(editor.commands.toggleCloze()).toBe(false);
    editor.commands.setContent(
      `<p><span data-cloze="${LIMITS.flashcardPartNumberMax}">one</span> two</p>`,
    );
    select("two");
    expect(editor.commands.toggleCloze()).toBe(false);
  });

  it("types after a blank without extending the answer", () => {
    openEditor("<p>Paris</p>");
    editor.commands.selectAll();
    editor.commands.toggleCloze();

    editor.commands.setTextSelection(6);
    typeText(" is big");

    expect(written()).toBe("{{c1::Paris}} is big");
  });
});

describe("writing blanks in braces", () => {
  it("makes a blank once its braces close, with typing going on after it", () => {
    openEditor("<p></p>");

    typeText("{{Paris}} is in {{France}}, really");

    expect(written()).toBe("{{c1::Paris}} is in {{c2::France}}, really");
  });

  it("makes blanks from a sentence that arrives at once", () => {
    openEditor("<p></p>");

    insertAtOnce("{{Paris}} is in {{France}}, really");
    typeText("!");

    expect(written()).toBe("{{c1::Paris}} is in {{c2::France}}, really!");
  });

  it("makes a blank inside a sentence", () => {
    openEditor("<p>In we trust</p>");
    editor.commands.setTextSelection(4);

    typeText("{{tests}} ");

    expect(written()).toBe("In {{c1::tests}} we trust");
  });

  it("keeps the cursor inside the paragraph when another blank follows it", () => {
    openEditor("<p>a {{b}} {{c}}</p>");
    editor.commands.setTextSelection(3);

    typeText("{{x}}");

    expect(written()).toContain("{{c1::x}}");
  });

  it("turns selected words into a blank by typing {{ over them", () => {
    openEditor("<p>Paris is in France</p>");
    select("Paris ");

    typeText("{{");
    editor.commands.insertContent("still ");

    expect(written()).toBe("{{c1::Paris}} still is in France");
  });

  it("asks blanks with the same number together, and says so", () => {
    openEditor("<p></p>");

    typeText("{{c1::yin}} and {{c1::yang}} or {{both}}");

    expect(written()).toBe("{{c1::yin}} and {{c1::yang}} or {{c2::both}}");
    expect(
      Array.from(editor.view.dom.querySelectorAll('[title="Asked together"]')),
    ).toHaveLength(2);
  });

  it("leaves the braces of a formula alone", () => {
    openEditor("<p></p>");

    typeText("$$\\frac{{a}}");

    expect(editor.getText()).toBe("$$\\frac{{a}}");
  });

  it("hides the words beside a formula, not the braces in it", () => {
    openEditor("<p></p>");

    insertAtOnce("$$\\sqrt{{a}}$$ and {{b}} so");

    expect(editor.getText()).toBe("$$\\sqrt{{a}}$$ and b so");
  });

  it("makes blanks from pasted text", () => {
    openEditor("<p></p>");
    typeText("{{One}} ");

    pasteHtml("<p>{{Paris}} is in {{c1::<b>France</b>}}</p>");

    expect(written()).toBe(
      "{{c1::One}} {{c2::Paris}} is in {{c1::**France**}}",
    );
  });

  it("keeps the braces of code pasted into a code block", () => {
    openEditor("<pre><code></code></pre>");
    editor.commands.setTextSelection(1);

    pasteHtml("<p>&lt;p&gt;{{ msg }}&lt;/p&gt;</p>");

    expect(editor.state.doc.firstChild?.textContent).toBe("<p>{{ msg }}</p>");
  });

  it("stays text where cards are not cloze", () => {
    openEditor("<p></p>", null);

    typeText("{{Paris}}");
    pasteHtml('<p><span data-cloze="1">Rome</span></p>');

    expect(written()).toBe("{{Paris}}Rome");
  });
});
