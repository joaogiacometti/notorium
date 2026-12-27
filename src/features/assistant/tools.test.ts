import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatFolderPathsForModel } from "@/features/assistant/folder-list-contract";
import type { GuideName } from "@/features/assistant/guides";
import {
  buildAssistantTools,
  selectAssistantActiveTools,
} from "@/features/assistant/tools";
import type { AssistantChatRequest } from "@/features/assistant/validation";

// Card proposals wait for the flashcards guide, as in a chat that loaded it.
const FLASHCARDS_GUIDE: AssistantChatRequest["messages"] = [
  {
    id: "guide",
    role: "assistant",
    parts: [
      {
        type: "tool-loadGuide",
        toolCallId: "guide",
        state: "output-available",
        input: { guides: ["flashcards"] },
        output: { guides: ["flashcards"] },
      },
    ],
  },
];

class EmptyToolReads {
  searchLibrary = async (): Promise<{ hits: [] }> => ({ hits: [] });
  listFolders = async (): Promise<{ paths: string[] }> => ({ paths: [] });
}

describe("assistant tool availability", () => {
  it.each<{
    name: string;
    context: Pick<AssistantChatRequest, "draft" | "documentDraft">;
    editor?: string;
  }>([
    { name: "no editor", context: {} },
    {
      name: "flashcard",
      editor: "proposeFlashcardEdits",
      context: {
        draft: {
          sessionId: "card",
          revision: 0,
          type: "basic",
          front: "",
          back: "",
        },
      },
    },
    {
      name: "note",
      editor: "proposeNoteEdits",
      context: {
        documentDraft: {
          kind: "note",
          sessionId: "note",
          revision: 0,
          title: "Note",
          partial: false,
          blocks: [],
        },
      },
    },
  ])("exposes only the supported editor for $name", ({ context, editor }) => {
    expect(selectAssistantActiveTools(context)).toEqual([
      "proposeFlashcards",
      "searchLibrary",
      "listFolders",
      "loadGuide",
      "showAnswerChoices",
      ...(editor ? [editor] : []),
    ]);
  });
  it("accepts cards once a later guide load in the same reply adds the flashcards guide", async () => {
    const tools = buildAssistantTools(new EmptyToolReads());
    const load = (guides: GuideName[]) =>
      tools.loadGuide.execute?.(
        { guides },
        { toolCallId: "g", messages: [], context: {} },
      );
    const cards = {
      cards: [{ type: "basic", front: "What does ATP store?", back: "Energy" }],
      folder: "Biology",
    };
    await load(["teaching"]);
    expect(await load(["teaching", "flashcards"])).toEqual({
      guides: ["flashcards"],
    });
    expect(
      (tools.proposeFlashcards.inputSchema as z.ZodType).safeParse(cards)
        .success,
    ).toBe(true);
  });
  it("rejects card proposals until the flashcards guide is loaded", () => {
    const cards = {
      cards: [{ type: "basic", front: "What does ATP store?", back: "Energy" }],
      folder: "Biology",
    };
    const without = buildAssistantTools(new EmptyToolReads());
    expect(
      (without.proposeFlashcards.inputSchema as z.ZodType).safeParse(cards)
        .success,
    ).toBe(false);
    const withGuide = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    });
    expect(
      (withGuide.proposeFlashcards.inputSchema as z.ZodType).safeParse(cards)
        .success,
    ).toBe(true);
  });
  it("hides answer choices while learning support is off", () => {
    expect(selectAssistantActiveTools({ bypassLearning: true })).toEqual([
      "proposeFlashcards",
      "searchLibrary",
      "listFolders",
      "loadGuide",
    ]);
  });
  it("retains every tool definition for history without executing write proposals", () => {
    const tools = buildAssistantTools(new EmptyToolReads());
    expect(Object.keys(tools)).toHaveLength(7);
    expect(
      Object.entries(tools)
        .filter(([, value]) => value.execute)
        .map(([name]) => name),
    ).toEqual([
      "searchLibrary",
      "listFolders",
      "loadGuide",
      "showAnswerChoices",
    ]);
    for (const definition of Object.values(tools)) {
      expect(
        JSON.stringify(z.toJSONSchema(definition.inputSchema as z.ZodType)),
      ).not.toMatch(/"(oneOf|anyOf|allOf|const)"/);
    }
  });
  it("checks edit proposals against the open draft", () => {
    const note = {
      kind: "note" as const,
      sessionId: "note",
      revision: 0,
      title: "Note",
      partial: false,
      blocks: [{ id: "b0", markdown: "Text" }],
    };
    const tools = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
      documentDraft: note,
    });
    const schema = tools.proposeNoteEdits.inputSchema as z.ZodType;
    const edit = (markdown: string) => ({
      sessionId: "note",
      revision: 0,
      replacements: [{ firstBlockId: "b0", lastBlockId: "b0", markdown }],
    });
    expect(schema.safeParse(edit("New")).success).toBe(true);
    expect(schema.safeParse(edit("Text")).error?.issues[0]?.message).toBe(
      "replacement b0:b0 keeps the current content; expected changed Markdown",
    );
  });
  it("rejects a folder proposal that keeps the card's folder", () => {
    const tools = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
      draft: {
        sessionId: "card",
        revision: 0,
        type: "basic",
        front: "Name the OOP principles",
        back: "",
        folderPath: "CS",
      },
    });
    const schema = tools.proposeFlashcardEdits.inputSchema as z.ZodType;
    const move = (folder: string) => ({
      sessionId: "card",
      revision: 0,
      folder,
    });
    expect(schema.safeParse(move("CS::OOP")).success).toBe(true);
    expect(schema.safeParse(move("cs")).error?.issues[0]?.message).toBe(
      "folder is the card's current folder; expected a different path, or omit folder",
    );
    expect(schema.safeParse(move("CS:: ::OOP")).success).toBe(false);
    expect(schema.safeParse(move("A::B::C::D::E")).success).toBe(false);
  });
  it("checks proposed cards' folder path", () => {
    const schema = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    }).proposeFlashcards.inputSchema as z.ZodType;
    const propose = (folder: string) => ({
      folder,
      cards: [
        {
          type: "basic",
          front: "What does ATP store?",
          back: "Chemical energy",
        },
      ],
    });
    expect(schema.safeParse(propose("Biology::Cells")).success).toBe(true);
    expect(schema.safeParse(propose("Biology:: ::Cells")).success).toBe(false);
    expect(schema.safeParse(propose("A::B::C::D::E")).success).toBe(false);
    expect(
      schema.safeParse({
        ...propose("Biology"),
        cards: [{ type: "basic", front: " ", back: "x" }],
      }).success,
    ).toBe(false);
  });
  it.each([
    "Water boils at {{100 °C}} at sea level.",
    "The circumference of a circle is {{$2\\pi r$}}.",
    "The circumference of a circle is $C = {{2\\pi r}}$.",
    "{{c1::Oslo}} is the capital of {{c2::Norway}}.",
    "A template prints a {{variable}} with `{{ name }}`.",
  ])("accepts a cloze card: %s", (front) => {
    const schema = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    }).proposeFlashcards.inputSchema as z.ZodType;
    const result = schema.safeParse({
      folder: "Geometry",
      cards: [{ type: "cloze", front }],
    });
    expect(result.error?.issues).toBeUndefined();
  });
  it.each([
    ["has no blank", { type: "cloze", front: "Water boils at ____." }],
    [
      "hides an argument of a LaTeX command",
      { type: "cloze", front: "A radius: $r = \\frac{{{c1::d}}}{2}$" },
    ],
    [
      "has a good blank and one that hides an argument",
      { type: "cloze", front: "A {{radius}}: $r = \\frac{{{c2::d}}}{2}$" },
    ],
    [
      "has its braces around a block equation",
      { type: "cloze", front: "A {{circle}} has $C =$ {{$$2\\pi r$$}}" },
    ],
    ["asks everything it says", { type: "cloze", front: "{{100 °C}}" }],
    [
      "has a back",
      { type: "cloze", front: "Water boils at {{100 °C}}.", back: "100 °C" },
    ],
    ["has no answer", { type: "basic", front: "What boils at 100 °C?" }],
  ])("sends back a proposed card that %s", (_name, card) => {
    const schema = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    }).proposeFlashcards.inputSchema as z.ZodType;
    const result = schema.safeParse({ folder: "Physics", cards: [card] });
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0]?.message).toMatch(/^Card 1 .+; expected /);
  });
  it.each([
    [
      "the note it came from",
      "Which inputs does the respiration described in the note use?",
    ],
    [
      "the text it came from",
      "According to this text, what does respiration use?",
    ],
    ["the note's account", "In the note's account, what does respiration use?"],
    ["an image placeholder", "{{IMAGE_0}} Which organelle is shown?"],
    [
      "an image",
      "![cell](https://example.com/cell.png) Which organelle is shown?",
    ],
  ])("rejects a proposed card that cites %s", (_name, front) => {
    const schema = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    }).proposeFlashcards.inputSchema as z.ZodType;
    const result = schema.safeParse({
      folder: "Biology",
      cards: [
        {
          type: "basic",
          front: "What does ATP store?",
          back: "Chemical energy",
        },
        { type: "basic", front, back: "Oxygen and glucose" },
      ],
    });
    expect(result.error?.issues[0]?.message).toMatch(/^Card 2 /);
  });
  it.each([
    "Which inputs does cellular respiration use?",
    "What interval separates the note C from G?",
  ])("accepts a self-contained card: %s", (front) => {
    const schema = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
    }).proposeFlashcards.inputSchema as z.ZodType;
    expect(
      schema.safeParse({
        folder: "Biology",
        cards: [{ type: "basic", front, back: "Answer" }],
      }).success,
    ).toBe(true);
  });
  it("rejects a proposed card that copies the card open in the editor", () => {
    const tools = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
      draft: {
        sessionId: "card",
        revision: 0,
        type: "basic",
        front: "placeholder",
        back: "Oxygen",
      },
    });
    const schema = tools.proposeFlashcards.inputSchema as z.ZodType;
    const propose = (front: string) => ({
      folder: "ML",
      cards: [
        {
          type: "basic",
          front: "What does a linear SVM maximize?",
          back: "The margin",
        },
        { type: "basic", front, back: "Oxygen" },
      ],
    });
    expect(
      schema.safeParse(propose("placeholder")).error?.issues[0]?.message,
    ).toMatch(/^Card 2 /);
    // The same short answer to another question is a different card.
    expect(
      schema.safeParse(propose("What is the final electron acceptor?")).success,
    ).toBe(true);
  });
  it("accepts any new card while the open card is still empty", () => {
    const tools = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
      draft: {
        sessionId: "card",
        revision: 0,
        type: "basic",
        front: "",
        back: "",
      },
    });
    const schema = tools.proposeFlashcards.inputSchema as z.ZodType;
    expect(
      schema.safeParse({
        folder: "ML",
        cards: [
          {
            type: "basic",
            front: "What does a linear SVM maximize?",
            back: "The margin",
          },
        ],
      }).success,
    ).toBe(true);
  });
  it("rejects a proposed card that asks what the card under review asks", () => {
    const tools = buildAssistantTools(new EmptyToolReads(), {
      messages: FLASHCARDS_GUIDE,
      context: {
        kind: "review",
        front: "What is the **function** of the mitochondria?",
        hiddenBack: "Makes ATP",
      },
    });
    const schema = tools.proposeFlashcards.inputSchema as z.ZodType;
    const propose = (front: string) => ({
      folder: "Biology",
      cards: [{ type: "basic", front, back: "Answer" }],
    });
    expect(
      schema.safeParse(propose("What is the function of the mitochondria?"))
        .error?.issues[0]?.message,
    ).toMatch(/^Card 1 /);
    // A narrower card on the same topic shares most words but asks more.
    expect(
      schema.safeParse(
        propose("What is the function of the mitochondrial inner membrane?"),
      ).success,
    ).toBe(true);
  });
  it("lists folder paths for the model one per line", () => {
    expect(formatFolderPathsForModel({ paths: ["CS", "CS::OOP"] })).toBe(
      "Folders:\nCS\nCS::OOP",
    );
    expect(formatFolderPathsForModel({ paths: [] })).toBe(
      "The user has no folders yet.",
    );
  });
});
