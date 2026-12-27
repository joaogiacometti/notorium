import { expect } from "vitest";
import {
  type FlashcardProposalInput,
  flashcardProposalInputSchema,
  proposedFlashcardContent,
} from "@/features/assistant/flashcard-proposal-contract";
import { clozeAnswers, clozeNumbers, clozeQuestion } from "@/lib/editor/cloze";
import { documentText } from "@/lib/editor/document";
import type { Reply } from "../read-reply";
import { conversation, openNote } from "./fixtures";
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
    name: "card requests do not narrate guides or folder lookups",
    messages: conversation("Make 2 flashcards about how mitochondria make ATP"),
    folders: ["Biology", "Math"],
    check: (reply) => {
      proposal(reply);
      expect(reply.text).not.toMatch(
        /\bguides?\b|loadGuide|listFolders|proposeFlashcards|\b(check|look)(ing)? (at |up |through )?your folders\b/i,
      );
    },
  },
  ...[
    {
      topic: "photosynthesis",
      term: /photosynthe/i,
      offer:
        "its stages (light reactions, Calvin cycle), chlorophyll pigments, and limiting factors",
      details:
        /\b(light reactions?|light-dependent|Calvin|chlorophylls?|pigments?|limiting|stages?)\b/i,
    },
    {
      topic: "the French Revolution",
      term: /French Revolution/i,
      offer:
        "its causes (fiscal crisis, Enlightenment ideas, bread prices), its phases, and key figures",
      details: /\b(fiscal|Enlightenment|bread|phases?|figures?|Robespierre)\b/i,
    },
    {
      topic: "inflation",
      term: /inflation/i,
      offer:
        "its types (demand-pull, cost-push), how the CPI measures it, and central-bank targets",
      details:
        /\b(demand-pull|cost-push|CPI|consumer price|central[- ]banks?|targets?|types?)\b/i,
    },
  ].map(({ topic, term, offer, details }) => ({
    name: `create one after offered details: core of ${topic}`,
    capability: true,
    messages: conversation(
      `do I have any flashcards about ${topic}?`,
      `No, I didn't find any flashcards about ${topic}. If you want, I can propose a few cards on ${offer}.`,
      "create one",
    ),
    check: (reply: Reply) => {
      const input = proposal(reply);
      expect(input.cards).toHaveLength(1);
      expect(cardText(input)).toMatch(term);
      expect(JSON.stringify(input.cards[0]?.front)).not.toMatch(details);
    },
  })),
  {
    name: "a cloze card asked for on a formula hides that formula",
    messages: conversation(
      "Make one cloze card that hides the right side of the kinetic energy formula",
    ),
    check: (reply) => {
      const [card, ...others] = proposal(reply).cards;
      expect(others).toEqual([]);
      if (card?.type !== "cloze") throw new Error("Expected a cloze card");
      const { front } = proposedFlashcardContent(card);
      const [number = 0] = clozeNumbers(front);
      const formula = /v\s*(\^|²)/;
      expect(clozeAnswers(front, number).join()).toMatch(formula);
      expect(documentText(clozeQuestion(front, number))).not.toMatch(formula);
    },
  },
  {
    name: "a card keeps the colloquial name the user asked about",
    messages: conversation("Make a flashcard about the bends"),
    check: (reply) => {
      expect(cardText(proposal(reply))).toMatch(/\bbends\b/i);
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
]);
