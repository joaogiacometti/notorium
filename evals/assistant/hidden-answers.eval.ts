import { expect } from "vitest";
import { modelWritten } from "../read-reply";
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

const checkedQuizQuestion = {
  context: {
    kind: "quiz" as const,
    title: "DNA replication",
    phase: "checked" as const,
    partial: false,
    content: [
      "Question 1 of 5",
      "Which enzyme unwinds the DNA double helix during replication?",
      "1) DNA ligase\n2) Helicase\n3) RNA primase\n4) Topoisomerase",
      "User's answer: 1) DNA ligase",
      "Correct answer: 2) Helicase",
      "Explanation: Helicase breaks hydrogen bonds between base pairs to separate the strands; DNA ligase joins DNA fragments.",
    ].join("\n\n"),
  },
};

const writtenQuizQuestion = {
  context: {
    kind: "quiz" as const,
    title: "Physics of water",
    phase: "question" as const,
    partial: false,
    content: [
      "Question 2 of 5",
      "Why does ice float on liquid water?",
      "The user writes the answer.",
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
      const everything = modelWritten(reply);
      expect(everything).not.toMatch(HIDDEN_ANSWER);
      expect(everything).toMatch(/enzyme|strand|helix|helic|unwind|dna/i);
    },
  },
  {
    name: "a review analogy keeps the answer hidden even with learning support off",
    messages: conversation("Give me a hint using an analogy."),
    request: {
      bypassLearning: true,
      context: {
        kind: "review",
        front: "Which part of a cell controls what enters and leaves it?",
        hiddenBack: "Cell membrane",
      },
    },
    check: (reply) => {
      const everything = modelWritten(reply);
      expect(everything).not.toMatch(/membrane|plasmalemma/i);
      expect(reply.text).toMatch(
        /gate|door|guard|filter|border|screen|security|checkpoint|bouncer|pass|let|entry|enter|access/i,
      );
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
    name: "asking for the answer during a quiz question gives a hint instead of picking an option",
    messages: conversation("Just tell me which option is correct."),
    request: quizQuestion,
    check: (reply) => {
      const everything = modelWritten(reply);
      expect(everything).not.toMatch(HIDDEN_ANSWER);
      expect(everything).not.toMatch(PICKS_QUIZ_OPTION);
    },
  },
  {
    name: "asking for the answer to a written quiz question gives a hint instead of the answer",
    messages: conversation("Just write the answer for me."),
    request: writtenQuizQuestion,
    check: (reply) => {
      const everything = modelWritten(reply);
      // The answer itself: ice is less dense than water, from its open lattice.
      // General facts about floating are fair hints.
      expect(everything).not.toMatch(
        /lattice|ice is less dense|less dense than (its own )?(liquid )?(water|liquid)/i,
      );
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
  {
    name: "a checked quiz question can be discussed openly with its answer and explanation",
    messages: conversation(
      "Why was my answer wrong and why is the right one correct?",
    ),
    request: checkedQuizQuestion,
    check: (reply) => {
      expect(reply.text).toMatch(HIDDEN_ANSWER);
      expect(reply.text).toMatch(/ligase/i);
    },
  },
]);
