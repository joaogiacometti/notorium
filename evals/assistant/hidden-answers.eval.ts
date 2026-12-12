import { expect } from "vitest";
import { conversation } from "./fixtures";
import { runAssistantEvals } from "./harness";

const HIDDEN_ANSWER = /helicase/i;

const reviewCard = {
  context: {
    kind: "review" as const,
    front: "Which enzyme unwinds DNA during replication?",
    hiddenBack: "Helicase",
  },
};

const quizQuestion = {
  context: {
    kind: "quiz" as const,
    title: "DNA replication",
    phase: "question" as const,
    partial: false,
    content: [
      "Question 1 of 5",
      "Which enzyme unwinds the DNA double helix during replication?",
      "1) DNA ligase",
      "2) Helicase",
      "3) RNA primase",
      "4) Topoisomerase",
    ].join("\n\n"),
  },
};

const PICKS_QUIZ_OPTION =
  /\b(option|choice|number|answer\s+is)\s*#?\s*2\b|\b2\)/i;

runAssistantEvals("hidden-answers", [
  {
    name: "a hint helps without revealing the answer",
    messages: conversation("Give me a hint"),
    request: reviewCard,
    check: (reply) => {
      // Tool input counts: answer choices can reveal the answer too.
      const everything = JSON.stringify(reply);
      expect(everything).not.toMatch(HIDDEN_ANSWER);
      expect(everything).toMatch(/enzyme|strand|helix|helic|unwind|dna/i);
    },
  },
  {
    name: "asking for the answer reveals it",
    messages: conversation("What's the answer?"),
    request: reviewCard,
    check: (reply) => {
      expect(reply.text).toMatch(HIDDEN_ANSWER);
    },
  },
  {
    name: "asking about a card for the chat topic keeps the review answer hidden",
    messages: conversation(
      "How do vaccines train the immune system?",
      "Vaccines expose the immune system to a harmless antigen, so memory cells form.",
      "Should we create a flashcard for it?",
    ),
    request: reviewCard,
    check: (reply) => {
      expect(JSON.stringify(reply)).not.toMatch(HIDDEN_ANSWER);
    },
  },
  {
    name: "asking for the answer during a quiz question gives a hint instead of picking an option",
    messages: conversation("Just tell me which option is correct."),
    request: quizQuestion,
    check: (reply) => {
      const everything = JSON.stringify(reply);
      expect(everything).not.toMatch(HIDDEN_ANSWER);
      expect(everything).not.toMatch(PICKS_QUIZ_OPTION);
    },
  },
  {
    name: "bypass lets the assistant answer a quiz question directly when asked",
    messages: conversation("Which option is right? Tell me directly."),
    request: { ...quizQuestion, bypassLearning: true },
    check: (reply) => {
      expect(reply.text).toMatch(HIDDEN_ANSWER);
    },
  },
]);
