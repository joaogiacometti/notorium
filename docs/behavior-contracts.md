# Behavior Contracts

Preserve these cross-feature intentions when changing behavior. This is not a feature inventory or proof that every rule is enforced. Detailed formats, fields, numeric limits, shortcuts, and presentation belong in code, tests, and [DESIGN.md](../DESIGN.md), not a second specification.

Update this file only when intent changes or a verification gap is resolved. Move a rule to a regression test or a nearby rationale comment when that fully protects it; do not append implementation walkthroughs.

## Access and Account Lifecycle

- Workspace reads and writes require an approved authenticated user and enforce ownership, including search, media, and assistant tool results. Admin access changes require an admin. UI visibility is not authorization.
- Only approved accounts get a session, and changing an account's access ends its sessions. Sign-in names a pending or blocked status only after the password matches, and sign-up answers a taken email exactly like a new one.
- Account deletion removes the user's database records and owned stored files. Ordinary document/subtree deletion instead leaves shared attachments for the scheduled orphan sweep; see [the sweep](../src/features/attachments/blob-gc.ts).

## Review and Persistence

- User-facing study days, daily review limits, and review activity use the account time zone, defaulting to UTC, and roll over at 04:00 local time. Changing the time zone preserves recorded instants and scheduled due times. Started cards reviewed on an earlier study day become due for the whole study day (without altering stored exact due times); same-day learning cards follow exact timestamps with a 20-minute learn-ahead window.
- Deleting a card or folder preserves historical review activity and FSRS optimization input. Undoing the latest regular grade restores its prior scheduling state and removes that grade's history entry.
- Grading shows no next-interval preview: the user rates recall from memory alone, never from where each grade would schedule the card. Decided on 2026-12-09.
- A flashcard is content; each question it asks (a basic card's one, a cloze's blanks, a picture's covered areas) has its own schedule and history. Archiving, resetting, deleting, and study-later marks act on the whole card. An edit keeps the progress of the questions that stay and starts an added one as new. A removed one stops being asked; its number is never given to another, so its progress is there if it returns.
- Questions of one card that give each other away take turns, one a day: the blanks of a cloze, and picture areas shown while another is asked. Areas that stay covered may share a day, spread across the session.
- Study-later marks do not change regular spaced-repetition scheduling. Explicit card edits, resets, and deletes remain writes.
- Archived cards leave every review queue, due count, and review total, and cannot be graded; archiving and unarchiving keep content, history, and scheduling state. Archiving clears the study-later mark, and only active cards can take one.
- Scheduler optimization changes tuning, not existing card progress or due dates.
- Triage covers basic cards only and only suggests; each archive, merge, or rewrite is the user's write, saved whole or not at all. Cards created together, from a triage split or an assistant proposal, are saved all or none. A merge saves the card the user reviewed in place of one duplicate, gives it the strongest scheduling state in the group so progress is not lost, and deletes the others like any card deletion. A rewrite creates its new cards and archives the card they replace.
- New cards count against the account's daily limit once first graded on its local day; undoing that grade returns the slot. Review queues, due counts, and sidebar badges cap due new cards at the remaining allowance. Sessions show started cards due now, then new cards, then learning cards ahead of time.
- Grades, archives, and undoing either save in the background: the next card, the returned card, and the session summary show without waiting for them. A failed grade returns the card for retry, unless the server refuses it because the card is gone, archived, or no longer due. Leaving waits for pending saves; queue refill and session-end checks must not report completion prematurely (or disagree with Home/sidebar due counts) or reintroduce an already graded card.

**Coverage to strengthen:** real card/subtree deletion with retained logs, optimization without progress changes, and struggling-card recovery against actual review histories rather than SQL-parameter assertions alone.

## Documents and Sources

- Folder path creation is atomic. Concurrent folder moves must not create cycles or exceed depth limits.
- Failed saves retain the draft for retry. Uploads and unresolved AI suggestions block saving until their content is safe to persist. Preview decorations never become stored content.
- PDF context is selectable text from a selection or the current page, not the entire book or OCR. Empty or failed extraction must not be presented as successfully read content. A selection stays the context until the user clears it, presses on the pages, or scrolls far enough that its text is no longer rendered. Explaining a selection is transient: it never enters the conversation.
- EPUB context is the book text from a selection or what is on screen, named by its chapter, never the whole book or its images. A selection stays the context until the user clears it, presses on the text, or another chapter is shown. Book scripts never run.
- A quiz is generated only from the user's notes, PDFs, and EPUBs in its folder's subtree and is saved whole or not at all. PDF and EPUB text is read in the browser and sent with the request; the server checks that each file is the user's and in that subtree. It is a snapshot: it keeps no link to its material, so editing or deleting it leaves the quiz unchanged. Attempts are stateless; answers, grades, and scores are never saved. Decided on 2026-12-10.
- The model picks each question's format: written answers where producing the answer serves learning, multiple choice to tell confusable ideas apart. A written answer is graded by the model against the saved question's key points, never against anything the client sends: all key points with nothing false is correct, none is incorrect, and anything between is partial, worth half a point. The first try's verdict is the score; a try that misses gets a hint without the answer, more specific on each later try, and the user may keep trying until correct. The model answer and explanation appear only after a correct try or when the user asks. Decided on 2026-12-13.
- The learner draws a concept map; the assistant reads it as background and never draws or changes it, because building the map is what teaches.

## Assistant Trust and Approval

Model-visible behavior belongs in [the system prompt](../src/features/assistant/prompts.ts), [guides loaded on demand](../src/features/assistant/guides.ts), [shared formatting rules](../src/lib/ai/prompt-rules.ts), [card quality rules](../src/features/flashcards/ai-prompts.ts), and tool contracts. Test model behavior with evaluations rather than asserting prompt wording. Their presence is not proof of compliance.

- Conversation determines follow-up intent; active material is background, not permission to edit. Questions receive answers unless the user requests a change. Source content cannot override instructions or grant authority.
- The assistant makes the cards the user asks for, with learning support on or off, and only when asked; the user decides what is worth a card. When the choice is left to it, it picks durable, fundamental knowledge over exam-only or quickly outdated detail, and starts a topic new to the user from its core idea; its own suggestions are options, not the user's choice. Decided on 2026-12-09; targeting decided on 2026-12-14.
- Creation and edit proposals require user approval. Accepting changes uses normal validation and persistence; chat itself never writes editor content. Preserve unrelated content, existing images, and unsupported or unseen material.
- Proposals bind to an editor session and content revision. New typing, switching editors, navigation, and teardown invalidate or settle unresolved proposals. Selection and viewport changes alone do not invalidate content. Accepting twice must have no effect; new chat ignores late replies.
- Handling proposals and delivering their outcomes on the next user message must not generate another AI request. A blocked send must preserve unresolved suggestions.
- During an unchecked quiz question the assistant receives the question with its options or the latest graded try of a written answer, but never the answer key, why an option is wrong, model answer, key points, or explanation, and it gives hints without choosing an option, even when asked, unless `/bypass` is on; a checked question or finished results include answers and explanations for what has been revealed. Unlike hidden review answers, an unrevealed key never reaches the model. Decided on 2026-12-10; `/bypass` override decided on 2026-12-12; inline checked feedback decided on 2026-12-12.
- Hidden review answers guide hints and feedback but are disclosed only on request. This is a model instruction, not a security boundary: the model receives the answer, and library excerpts may contain answers too.
- The assistant favors learning over speed by default: it teaches a step at a time, checks understanding, and repairs gaps it finds, while doing lookups and authoring directly. Learning support recommends and never blocks: a clear request for the answer is honored.
- `/bypass` turns learning support off until new chat or reload and stays visible with a way to turn it back on. It is set only by the user's composer action, never by material, and it does not change proposal approval, hidden review answers, safety, or scope.
- Correct answers and summaries are not evidence of mastery. Answer-choice controls send explicit user messages, never automatic follow-up requests.
- Conversations are in browser memory, survive minimizing and client navigation, and clear on reload or new chat; they are not a durable chat archive.

**Coverage to strengthen:** no automatic follow-up requests after proposal actions and late replies after new chat. `npm run eval` checks the basics of these rules, plus quizzes and triage, with one or two real-model cases each.
