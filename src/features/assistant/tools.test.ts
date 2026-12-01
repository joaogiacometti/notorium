import { describe, expect, it } from "vitest";
import { z } from "zod";
import { formatFolderPathsForModel } from "@/features/assistant/folder-list-contract";
import {
  buildAssistantTools,
  selectAssistantActiveTools,
} from "@/features/assistant/tools";
import type { AssistantChatRequest } from "@/features/assistant/validation";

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
      "listFolders",
      "showAnswerChoices",
      ...(editor ? [editor] : []),
    ]);
  });
  it("hides answer choices while learning support is off", () => {
    expect(selectAssistantActiveTools({ bypassLearning: true })).toEqual([
      "searchLibrary",
      "listFolders",
    ]);
  });
  it("retains every tool definition for history without executing write proposals", () => {
    const tools = buildAssistantTools(new EmptyToolReads());
    expect(Object.keys(tools)).not.toContain("proposeFlashcards");
    expect(Object.keys(tools)).toHaveLength(5);
    expect(
      Object.entries(tools)
        .filter(([, value]) => value.execute)
        .map(([name]) => name),
    ).toEqual(["searchLibrary", "listFolders", "showAnswerChoices"]);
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
      draft: {
        sessionId: "card",
        revision: 0,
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
  it("lists folder paths for the model one per line", () => {
    expect(formatFolderPathsForModel({ paths: ["CS", "CS::OOP"] })).toBe(
      "Folders:\nCS\nCS::OOP",
    );
    expect(formatFolderPathsForModel({ paths: [] })).toBe(
      "The user has no folders yet.",
    );
  });
});
