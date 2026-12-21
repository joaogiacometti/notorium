// Only guidance with evidence or broad expert agreement behind it; layout and
// formatting are left to the writer, since nothing supports one over another.
// - Wozniak, Twenty rules of formulating knowledge:
//   https://super-memory.com/articles/20rules.htm ("minimum information" is
//   about the recall target, not character count)
// - Matuschak, How to write good prompts: https://andymatuschak.org/prompts/
// - Nielsen, Augmenting long-term memory: https://augmentingcognition.com/ltm.html
// - Gwern, Spaced repetition, on what is worth a card:
//   https://gwern.net/spaced-repetition
// - Producing an answer beats recognizing one, and practice transfers best to
//   uses like it: Rowland 2014 (doi:10.1037/a0037559); Pan and Rickard 2018
//   (https://pubmed.ncbi.nlm.nih.gov/29733621/)
// - Examples help learn abstract concepts: Rawson, Thomas, and Jacoby 2015,
//   "The power of examples"

/** How a card is formulated, for writing, editing, judging, and drafting. */
export const FLASHCARD_CARD_SHAPE_RULES = [
  "- One target per card: one fact, relationship, contrast, cause, or step. Split targets that can be forgotten independently; keep a contrast or causal link together when that link is the target.",
  "- Specific, unambiguous front: one clear question or task with one answer, giving the context needed (field, conditions) without revealing the answer. Give similar cards distinct fronts.",
  "- Produce, do not pick: instead of yes/no or either/or fronts, ask for the reason, condition, or example that decides it.",
  "- No long lists: never ask for about five or more items at once; write one card per item cued by what identifies it, and turn sequences into transitions and why they happen.",
  "- Concise, faithful back: answer exactly what the front asks, keeping conditions, signs, units, negations, and qualifications; anything more belongs on another card. A short concrete example may clarify an abstract idea; to practise applying it, write an application card. Follow the requested recall direction (when an example is the cue, put it on the front).",
  "- Honesty and targeted edits: preserve source meaning, attribute contested claims, and acknowledge uncertainty rather than invent. On targeted edits, change only what was requested without narrowing the target or adding unasked examples.",
].join("\n");

/** What is worth a card in a deck kept for years. */
export const FLASHCARD_VALUE_RULES = [
  "Judge a card by whether the learner will still use it years from now.",
  "- Worth a card: concepts, mechanisms, principles, relationships, notation, vocabulary, reusable skills, basic facts, and reused numbers or dates (constants, orders of magnitude, turning points).",
  "- Not worth a card: course logistics; one textbook's or slide's wording or teaching example; exam-only numbers, dates, or cases; obsolete tools or fast-changing details like versions; procedures memorized without their purpose.",
  "- When a low-value card hides a fundamental idea, name that idea as the better recall target.",
].join("\n");
