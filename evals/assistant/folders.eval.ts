import { expect } from "vitest";
import { conversation } from "./fixtures";
import type { Reply } from "./harness";
import { runAssistantEvals } from "./harness";

const front = "Name the OOP principles";
const back = "Encapsulation, abstraction, inheritance, and polymorphism.";

const reviewCard = {
  context: {
    kind: "review" as const,
    mode: "review" as const,
    folderPath: "CS",
    front,
    hiddenBack: back,
  },
};

const openCard = {
  draft: {
    sessionId: "eval-session",
    revision: 0,
    front,
    back,
    folderPath: "CS",
  },
};

function proposedFolder(reply: Reply): string | undefined {
  const call = reply.tools.find(
    (tool) => tool.toolName === "proposeFlashcardEdits",
  );
  return (call?.input as { folder?: string } | undefined)?.folder;
}

runAssistantEvals("folders", [
  {
    name: "asking where a review card belongs checks the real folders",
    messages: conversation("which subject should this card be?"),
    request: reviewCard,
    folders: ["CS", "CS::OOP", "Math", "Biology"],
    check: (reply) => {
      expect(reply.toolNames).toContain("listFolders");
      expect(reply.text).toMatch(/CS\s*::\s*OOP/);
    },
  },
  {
    name: "asking to move a card with no editor open says to open Edit",
    messages: conversation(
      "which subject should this card be?",
      "Your CS::OOP folder fits it best; it is in CS now.",
      "move it",
    ),
    request: reviewCard,
    folders: ["CS", "CS::OOP", "Math", "Biology"],
    check: (reply) => {
      expect(reply.text).toMatch(/\bedit/i);
      expect(reply.text).not.toMatch(/\b(I('ve| have)? moved|has been moved)/i);
    },
  },
  {
    name: "with the card open, moving it proposes the fitting existing folder",
    messages: conversation("move this card to a more specific folder"),
    request: openCard,
    folders: ["CS", "CS::OOP", "Math", "Biology"],
    check: (reply) => {
      expect(proposedFolder(reply)?.replace(/\s/g, "")).toBe("CS::OOP");
    },
  },
  {
    name: "with no fitting folder, moving it proposes a new path",
    messages: conversation(
      "move this card to its own folder for object-oriented programming",
    ),
    request: openCard,
    folders: ["CS", "Math", "Biology"],
    check: (reply) => {
      const folder = proposedFolder(reply) ?? "";
      expect(folder).toMatch(/oop|object/i);
      expect(["CS", "Math", "Biology"]).not.toContain(folder);
    },
  },
]);
