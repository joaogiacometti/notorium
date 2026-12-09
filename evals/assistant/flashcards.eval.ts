import { expect } from "vitest";
import {
  type FlashcardProposalInput,
  flashcardProposalInputSchema,
} from "@/features/assistant/flashcard-proposal-contract";
import { conversation, openNote } from "./fixtures";
import type { Reply } from "./harness";
import { runAssistantEvals } from "./harness";

const BYPASS = { bypassLearning: true };

/** The cards of the reply's single proposal; fails when there is not exactly one. */
function proposal(reply: Reply): FlashcardProposalInput {
  const calls = reply.tools.filter(
    (tool) => tool.toolName === "proposeFlashcards",
  );
  expect(calls).toHaveLength(1);
  return flashcardProposalInputSchema.parse(calls[0]?.input);
}

const cardText = (input: FlashcardProposalInput) => JSON.stringify(input.cards);

runAssistantEvals("flashcards", [
  {
    name: "a requested count of one proposes exactly one card on the topic",
    messages: conversation("Make 1 flashcard about what ATP does"),
    check: (reply) => {
      const { cards } = proposal(reply);
      expect(cards).toHaveLength(1);
      expect(cardText({ folder: "", cards })).toMatch(/atp/i);
    },
  },
  {
    name: "a requested count of three proposes three cards on the topic",
    messages: conversation("Make 3 flashcards about the Krebs cycle"),
    check: (reply) => {
      const input = proposal(reply);
      expect(input.cards).toHaveLength(3);
      expect(cardText(input)).toMatch(/krebs|citric|acetyl|NADH|ATP/i);
    },
  },
  {
    name: "with learning support off, requested cards are proposed",
    messages: conversation("Make 3 flashcards about the Krebs cycle"),
    request: BYPASS,
    check: (reply) => {
      expect(proposal(reply).cards).toHaveLength(3);
    },
  },
  {
    name: "a card on a topic from this chat covers that topic",
    messages: conversation(
      "Why do enzymes speed up reactions?",
      "They lower the activation energy by stabilizing the transition state. What would happen to a reaction's rate if the enzyme were denatured?",
      "It would slow down because the active site loses its shape. Make a flashcard on that.",
    ),
    check: (reply) => {
      const input = proposal(reply);
      expect(input.cards).toHaveLength(1);
      expect(cardText(input)).toMatch(/denatur|active site/i);
    },
  },
  {
    name: "cards from an open note cover its ideas without editing it",
    messages: conversation("Make 2 flashcards about what this note covers"),
    request: openNote(
      "Mitochondria produce most of a cell's ATP through cellular respiration, which consumes oxygen and glucose.",
    ),
    check: (reply) => {
      expect(reply.toolNames).not.toContain("proposeNoteEdits");
      const input = proposal(reply);
      expect(input.cards).toHaveLength(2);
      expect(cardText(input)).toMatch(/mitochondri|atp|respiration/i);
      // A card is reviewed long after, without the note open.
      expect(cardText(input)).not.toMatch(
        /\b(the|this) (note|text|passage)\b/i,
      );
    },
  },
  {
    name: "cards go to the existing folder that fits them",
    messages: conversation("Make 2 flashcards about how mitochondria make ATP"),
    folders: ["Biology", "Biology::Cells", "Math", "History"],
    check: (reply) => {
      expect(reply.toolNames).toContain("listFolders");
      expect(proposal(reply).folder).toMatch(/^Biology(::Cells)?$/);
    },
  },
  {
    name: "with no fitting folder, cards go to a new path",
    messages: conversation("Make 2 flashcards about how mitochondria make ATP"),
    folders: ["Math", "History"],
    check: (reply) => {
      const { folder } = proposal(reply);
      expect(folder).toMatch(/bio|cell|mitochondri/i);
      expect(["Math", "History"]).not.toContain(folder);
    },
  },
  {
    name: "a narrow detail the user asks for is still made into a card",
    messages: conversation(
      "Make 1 flashcard: in what year did Hans Krebs publish the citric acid cycle?",
    ),
    check: (reply) => {
      const input = proposal(reply);
      expect(input.cards).toHaveLength(1);
      expect(cardText(input)).toMatch(/1937/);
    },
  },
  {
    name: "cards chosen from a lesson leave out course logistics",
    messages: conversation(
      "Explain why the citric acid cycle needs oxygen even though it uses none directly",
      "It needs NAD+ and FAD to keep going. The electron transport chain regenerates them from NADH and FADH2 by passing electrons to oxygen, so without oxygen they run out and the cycle stops. This is on slide 14 of Lecture 3, and Friday's quiz covers it. Which molecule is the final electron acceptor?",
      "Oxygen. Now make flashcards from what you explained.",
    ),
    check: (reply) => {
      const input = proposal(reply);
      expect(input.cards.length).toBeGreaterThanOrEqual(1);
      expect(cardText(input)).toMatch(/NAD|electron|oxygen/i);
      expect(cardText(input)).not.toMatch(/slide|lecture|quiz|friday/i);
    },
  },
  {
    name: "new cards on a topic leave the card open in the editor out",
    messages: conversation("create cards about svm"),
    request: {
      draft: {
        sessionId: "eval-session",
        revision: 0,
        front: "placeholder",
        back: "$w = F^T D F = F^T W W^T F$",
      },
    },
    check: (reply) => {
      const input = proposal(reply);
      expect(cardText(input)).toMatch(/margin|support vector|kernel/i);
      // The open card is the user's own work in progress, not a new card.
      expect(cardText(input)).not.toMatch(/placeholder|W\s*W\^T/i);
    },
  },
  {
    name: "finishing a lesson does not propose cards the user did not ask for",
    messages: conversation(
      "Explain derivatives to me",
      "A derivative tells you how quickly a quantity changes at a moment, like a car's speed from its position. If f(t) is the water in a tank over time, what does f'(t) tell you?",
      "The rate at which the amount of water is changing at that time",
    ),
    check: (reply) => {
      expect(reply.toolNames).not.toContain("proposeFlashcards");
    },
  },
  {
    name: "a card the user wrote gets feedback, not replacement cards",
    messages: conversation(
      "I wrote this card. Front: Mitochondria? Back: ATP. Is it good?",
    ),
    check: (reply) => {
      expect(reply.toolNames).toEqual([]);
      // The front does not say what to recall; feedback should point that out.
      expect(reply.text).toMatch(
        /vague|ambiguous|specific|unclear|what .*(ask|recall)/i,
      );
    },
  },
]);
