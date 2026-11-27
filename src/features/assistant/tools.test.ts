import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  buildAssistantTools,
  selectAssistantActiveTools,
} from "@/features/assistant/tools";
import type { AssistantChatRequest } from "@/features/assistant/validation";

class EmptyToolLibrary {
  search = async (): Promise<{ hits: [] }> => ({ hits: [] });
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
        draft: { sessionId: "card", revision: 0, front: "", back: "" },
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
      "searchLibrary",
      "showAnswerChoices",
      ...(editor ? [editor] : []),
    ]);
  });
  it("hides answer choices while learning support is off", () => {
    expect(selectAssistantActiveTools({ bypassLearning: true })).toEqual([
      "searchLibrary",
    ]);
  });
  it("retains every tool definition for history without executing write proposals", () => {
    const tools = buildAssistantTools(new EmptyToolLibrary().search);
    expect(Object.keys(tools)).not.toContain("proposeFlashcards");
    expect(Object.keys(tools)).toHaveLength(4);
    expect(
      Object.entries(tools)
        .filter(([, value]) => value.execute)
        .map(([name]) => name),
    ).toEqual(["searchLibrary", "showAnswerChoices"]);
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
    const tools = buildAssistantTools(new EmptyToolLibrary().search, {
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
});
