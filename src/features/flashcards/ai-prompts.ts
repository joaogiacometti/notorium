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
export const FLASHCARD_CARD_SHAPE_RULES = `Write each card so the learner retrieves one target: a fact, relationship, contrast, cause, or step. Split targets that can be forgotten independently, since a card recalled only in part still gets graded as known; keep a contrast or causal link together when that relationship is the target. Make the front one specific question or task with one correct answer, the same at every review, giving the context needed to identify it, such as the field or conditions, without revealing it. Ask for the answer to be produced, not picked: instead of a yes/no or either/or front, ask for the reason, condition, or example that decides it. Never ask for a set of about five or more items at once: write one card per item, each cued by what identifies it, and turn a sequence into cards for each transition and why it happens. Give similar cards fronts that tell them apart. The back answers exactly what the front asks, as briefly as completeness allows, keeping conditions, signs, units, negations, and qualifications; anything more belongs on another card. For an abstract idea, a short concrete example on the back aids understanding, but it is read, not recalled; to practise using the idea, write a card that applies it to a new case. Follow the requested recall direction; when an example is the cue, put it on the front. Keep source meaning accurate, attribute contested claims, and acknowledge missing or uncertain information rather than invent it. For targeted edits, apply these principles only within the requested change: preserve unrelated wording, formatting, and answer parts, and do not narrow the recall target or add an example unless asked.`;

/** What is worth a card in a deck kept for years. */
export const FLASHCARD_VALUE_RULES = `Judge a card by whether the learner will still use it years from now. Worth a card: the concepts, mechanisms, principles, relationships, notation, vocabulary, and skills a field keeps reusing, including advanced ideas that matter in it; basic facts count too, being cheap to keep and costly to forget. Not worth a card: course logistics; one textbook's or slide's wording or teaching example; numbers, dates, and cases that matter only for one exam; rules, methods, or tools that are obsolete or unused in practice; details that change quickly, such as versions; and procedures memorized without their purpose. A number or date earns a card when it is reused, such as a constant, an order of magnitude, or a turning point. When a low-value card hides a fundamental idea, name that idea as the better recall target.`;
