export const LIMITS = {
  maxFolders: 500,
  maxChildFoldersPerFolder: 50,
  maxFolderNestingDepth: 4,
  maxNotesPerFolder: 1000,
  maxFilesPerFolder: 200,
  maxAttachmentsPerNote: 20,
  maxAttachmentsPerFlashcard: 10,
  maxFlashcardsPerFolder: 10000,

  noteTitleMax: 200,
  noteContentMax: 100000,
  // 4 MB. Editor images upload as multipart bytes to the
  // /api/attachments/image route handler; Vercel caps function request bodies at
  // 4.5 MB, so the accepted size stays safely below that (with multipart
  // overhead headroom). Server-side optimization shrinks most uploads further.
  attachmentMaxBytes: 4194304,
  // Bound multipart fields and headers as well as the image itself.
  attachmentRequestMaxBytes: 4194304 + 65536,
  attachmentUploadRateLimitPrefix: "ratelimit:attachments:upload",
  attachmentUploadRateLimitPerDay: 200,

  fileTitleMax: 200,
  fileNameMax: 255,
  // An EPUB CFI is a path through the book's structure: usually tens of
  // characters, longer only in deeply nested markup.
  fileLocationMax: 2000,
  // 100 MB. Files upload straight from the browser to media storage with a
  // short-lived client token, so Vercel's function body cap does not apply.
  fileMaxMegabytes: 100,
  fileMaxBytes: 100 * 1024 * 1024,
  fileUploadRateLimitPrefix: "ratelimit:files:upload",
  fileUploadRateLimitPerDay: 50,

  quizTitleMax: 200,
  // Material text one quiz generation reads (note content_text characters plus
  // PDF text): about 50k tokens, so a quiz costs a bounded amount whatever the
  // user selects.
  quizMaterialMaxChars: 200_000,
  // The prompt built from that text (Markdown, links, LaTeX, escaping) may
  // grow; past this the request is refused rather than sent.
  quizPromptMaxChars: 300_000,
  quizSourceNotesMax: 500,
  quizSourcePdfsMax: 20,
  quizQuestionMaxChars: 2000,
  quizOptionMaxChars: 500,
  quizOptionFeedbackMaxChars: 500,
  quizExplanationMaxChars: 2000,
  quizModelAnswerMaxChars: 2000,
  quizKeyPointMaxChars: 300,
  // A written answer to one short-answer question: a few sentences or a
  // worked result, not an essay.
  quizWrittenAnswerMaxChars: 3000,
  quizGradeFeedbackMaxChars: 1500,
  quizGenerationRateLimitPrefix: "ratelimit:ai:quiz",
  // A stop for a looping client or retry bug, not a quota anyone should reach;
  // each generation also takes one unit of the shared assistant budget.
  quizGenerationsPerDay: 50,

  flashcardFrontMax: 1000,
  flashcardBackMax: 4000,
  // Ids per GET /api/flashcards/contents request. 100 UUIDs keep the query
  // string near 4 KB, well under proxy URL limits; the client splits larger
  // copy selections into several requests.
  flashcardContentsReadMax: 100,
  // Cap for "Select all" across pages: keeps the id read, bulk action body,
  // and chunked copy requests fast and well below request-size limits.
  flashcardBulkSelectMax: 1000,

  folderNameMax: 100,

  accountNameMax: 100,

  authEmailMax: 254,
  authPasswordMin: 8,
  authPasswordMax: 128,
  authNameMin: 2,
  authNameMax: 100,

  searchQueryMin: 2,
  searchQueryMax: 200,
  searchResultsLimit: 50,
  contentPreviewTruncate: 100,

  reviewDueLimitDefault: 50,
  reviewDueLimitMax: 200,
  // New cards a user may start per local day; 0 pauses new cards.
  newCardsPerDayDefault: 20,
  newCardsPerDayMax: 9999,

  pageSizeMin: 1,
  pageSizeMax: 500,

  rateLimitStoreTimeoutMs: 5000,
  authRateLimitMaxAttempts: 10,
  authRateLimitWindowSeconds: 60,
  authRateLimitPrefix: "ratelimit:auth",
  passwordResetRateLimitPrefix: "ratelimit:auth:password-reset",
  passwordResetRateLimitPerDay: 3,
  deleteAccountRateLimitPrefix: "ratelimit:auth:delete-account",
  // Bounds password guesses through a signed-in session, whatever the IP.
  deleteAccountAttemptsPerDay: 10,
  aiAssistantRateLimitPrefix: "ratelimit:ai:assistant",
  // Chat, explanations, and triage share it; triage also drafts every merge
  // and rewrite in the background, one unit each.
  aiAssistantRateLimitPerDay: 1000,
  // The whole chat is resent each turn (it is not persisted), so these caps
  // bound the prompt size of every assistant request.
  assistantMaxMessages: 40,
  assistantMessageMaxChars: 4000,
  // Far above what `AI_LIMITS.assistantMaxOutputTokens` can produce at any
  // tokenizer ratio: a reply over it would make every later turn fail.
  assistantReplyMaxChars: 16000,
  // Library search answers "do I have anything on X?" with a few excerpts,
  // never whole documents, so a search adds little to the prompt.
  assistantLibrarySearchTermsMax: 4,
  assistantLibrarySearchTermMaxChars: 60,
  assistantLibraryHitsPerKind: 4,
  assistantLibraryExcerptMaxChars: 120,
  // Cards one triage run judges. Their text plus duplicate candidates must fit
  // one model request, and the suggestions one sitting of review.
  flashcardTriageBatchMax: 60,
  // Similar cards from the whole library offered per batch card as duplicates,
  // and the minimum IDF-weighted front/back score to enter that candidate pool.
  flashcardTriageCandidatesPerCard: 5,
  flashcardTriageCandidateMinScore: 0.32,
  // Per card face in the triage prompt; enough to judge what a card asks.
  flashcardTriageFaceMaxChars: 500,
  flashcardTriageReasonMaxChars: 300,
  flashcardTriageConceptMaxChars: 200,
  // Each face of a drafted card, as model Markdown.
  flashcardTriageDraftMaxChars: 1500,
  // Cards the AI drafts for one review list: a triage rewrite that splits a
  // card, or the new cards the assistant proposes. Each is reviewed in the list.
  flashcardDraftsMax: 8,
  // Real duplicates come in twos and threes; a bigger group is a model
  // grouping unrelated cards, and accepting it would delete them.
  flashcardTriageMergeMax: 5,
  // Suggestions whose cards are drafted at once after a triage run; the rest
  // wait, so a large run does not hold every browser connection.
  flashcardTriageDraftsInFlightMax: 4,
  // The create dialog's "similar cards" hint: shortest front worth checking,
  // minimum deck-IDF similarity score, candidate pool size re-ranked in app
  // code, and how many matches to show.
  similarFlashcardFrontMinChars: 8,
  similarFlashcardMinScore: 0.47,
  similarFlashcardCandidatePoolMax: 40,
  similarFlashcardsMax: 3,
  trustedProxyCount: 0,
  ipAddressMaxLength: 64,
} as const;

// A folder path joins up to `maxFolderNestingDepth` names with "::".
export const FOLDER_PATH_MAX_CHARS =
  LIMITS.maxFolderNestingDepth * (LIMITS.folderNameMax + 2);

export const AI_LIMITS = {
  assistantMaxOutputTokens: 4000,
  // Well above the reply's 80 words: thinking counts against this budget, and a
  // cut-off explanation is shown as a failure rather than as partial text.
  selectionExplanationMaxOutputTokens: 1000,
  // A full batch's suggestions, plus the low-effort thinking triage always
  // uses, fit well below; the cards are drafted per suggestion.
  flashcardTriageMaxOutputTokens: 8000,
  // The cards for one suggestion: a merged card, or a split's few cards.
  flashcardTriageDraftMaxOutputTokens: 4000,
  // The longest quiz (25 questions with explanations and LaTeX) plus the
  // thinking quiz generation always uses, per model step.
  quizMaxOutputTokens: 32000,
  // Both model attempts and the review together, under the generate route's
  // 300 s maxDuration, so a slow run fails cleanly instead of being cut off.
  quizGenerationTimeoutMs: 270_000,
  // A review of the longest quiz: a short worked answer per question plus
  // the thinking it uses to solve them.
  quizReviewMaxOutputTokens: 16000,
  // The review's share of the generation time; a slow review is skipped
  // rather than failing a quiz that already passed its checks.
  quizReviewTimeoutMs: 100_000,
  // One grade with the low-effort thinking grading always uses.
  quizGradeMaxOutputTokens: 3000,
} as const;
