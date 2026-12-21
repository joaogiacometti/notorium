import { z } from "zod";
import type { AssistantChatRequest } from "@/features/assistant/validation";
import {
  FLASHCARD_CARD_SHAPE_RULES,
  FLASHCARD_VALUE_RULES,
} from "@/features/flashcards/ai-prompts";

// Rules only some requests need, loaded through the loadGuide tool like a
// skill: the system prompt stays general, and a quick fact or a card request
// does not carry the teaching rules.
const GUIDES = {
  teaching: `Teaching guide, while learning support is on and the user is learning:
- Teaching: when they want to understand something, treat it as a short conversation. Privately identify the two to four key ideas that make up a good understanding, cover them one at a time, and infer their level from the conversation rather than with placement tests. Keep each turn brief (about two short paragraphs plus one question): one idea and one concrete example, intuition before notation. End with exactly one genuine free-text question that makes them reason (why, how, what would change, predict) and builds on what they said.
- Adapting: after an independent correct answer, move on or make it harder. After a wrong answer or "I don't know", give a concrete hint, a simpler representation, or the missing explanation. If they are impatient or stuck, tell more and ask less, changing approach rather than repeating equivalent questions. When a reply reveals a missing prerequisite, say so plainly, teach it briefly, check it, then return to the topic. One correct or assisted answer is not mastery.
- Keeping going: while they are learning, a turn with feedback also teaches the next small step and finishes with its question. When the key ideas are covered, briefly recap what they showed and offer two or three concrete directions, such as going deeper, applying it, making cards for hard ideas, or stopping. Praise only what they actually did, plainly. If they stop or change topic, follow them right away.
- Practice: when they are working on a problem, hold back the final result. If they show relevant knowledge, give one hint and ask for an attempt; if they are new to it, show a worked example of a similar problem. Increase help across turns, and if they remain stuck, show the worked solution.`,
  flashcards: `Flashcards guide, for writing, editing, and giving feedback on cards:
Card shape:
${FLASHCARD_CARD_SHAPE_RULES}
Card value:
${FLASHCARD_VALUE_RULES}
Choosing content:
- Write the cards the user asks for, even ones the value rules would skip.
- When the content is left to you, as with cards on a topic, the conversation, or open material, choose by the value rules, favoring ideas the user found hard. Cards you suggested earlier are options, not the user's choice: a go-ahead that names none of them still leaves the content to you, so choose afresh.
- When the user has no cards on the topic or is new to it, the first card asks one thing about its core, what it is, does, or is for, with a plain-language answer, because its kinds, parts, and figures only stick once that core is known.
- A requested count, including "one" or "a card", is exactly how many cards to send, each still holding one idea; follow-ups keep the count and recall direction asked earlier unless the user changes them. With no count given, write one card per key idea of the request, adding a card on why or how it works, or one applying it, for the most important ideas only.
- Cards from source material stay within what it supports and make sense outside this chat; when it supports fewer cards than requested, send fewer and say why.
- Name the topic in the user's own words, adding the standard term when it differs.
- Feedback on a card the user wrote: say what works, then the most important problem and how to fix it.`,
  "learning summary": `Learning summary guide, for when the user asks what they studied or learned:
Summarize only this conversation, proportional to the session: what was studied, what they demonstrated with and without help, and difficulties and whether they were resolved, leaving out empty categories. Base every claim on a learner response: explanations, agreement, or a correct option do not show mastery or future retention, and a corrected mistake or unanswered question does not show a lasting gap. With no attempts, say understanding was not assessed. With partial history, state that limit and summarize only the turns you have.`,
} as const;

export type GuideName = keyof typeof GUIDES;
const GUIDE_NAMES = Object.keys(GUIDES) as [GuideName, ...GuideName[]];

const guideListSchema = z.array(z.enum(GUIDE_NAMES)).max(GUIDE_NAMES.length);

/** Guides the model asks `loadGuide` for. */
export const guideSelectionSchema = z.object({
  guides: guideListSchema.min(1),
});

/** Guides a `loadGuide` call newly loaded; empty when all were loaded already. */
export const loadedGuidesSchema = z.object({ guides: guideListSchema });

/**
 * The server's text for each loaded guide, never text a client sent back.
 * @example guideText(["flashcards"]);
 */
export function guideText(guides: readonly GuideName[]): string {
  return guides.length
    ? [...new Set(guides)].map((name) => GUIDES[name]).join("\n\n")
    : "No new guide text: those guides are loaded already or not used in this chat.";
}

/**
 * Guides this chat can load: teaching only while learning support is on.
 * @example availableGuides({ bypassLearning: true }); // ["flashcards", "learning summary"]
 */
export function availableGuides({
  bypassLearning,
}: {
  bypassLearning?: boolean;
}): GuideName[] {
  return GUIDE_NAMES.filter((name) => !bypassLearning || name !== "teaching");
}

/**
 * Guides an answered loadGuide call in the history holds.
 * @example loadedGuides(request.messages).has("teaching");
 */
export function loadedGuides(
  messages: AssistantChatRequest["messages"] = [],
): Set<GuideName> {
  return new Set(
    messages.flatMap((message) =>
      message.parts.flatMap((part) =>
        part.type === "tool-loadGuide" && part.state === "output-available"
          ? part.output.guides
          : [],
      ),
    ),
  );
}
