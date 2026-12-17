import { LIMITS } from "@/lib/config/limits";

export type ActionErrorParams = Record<string, string | number>;

export type ActionErrorResult = {
  success?: false;
  errorCode: ErrorCode;
  errorParams?: ActionErrorParams;
};

/**
 * A Server Action outcome: `success: true` plus the fields of `TData`, or a
 * typed error the client resolves to a message.
 *
 * @example
 * type MoveNoteResult = ActionResult<{ folderId: string }>;
 */
export type ActionResult<TData extends object = Record<never, never>> =
  | ({ success: true } & TData)
  | ActionErrorResult;

/** A write that reports only whether it succeeded. */
export type MutationResult = ActionResult;

export function actionError(
  errorCode: ErrorCode,
  options: { errorParams?: ActionErrorParams } = {},
): ActionErrorResult {
  return { success: false, errorCode, errorParams: options.errorParams };
}

/**
 * Narrow an untrusted response body to an `ActionErrorResult`, falling back to
 * `common.generic` when it is not one (an HTML error page, a network proxy, or
 * a code this client does not know).
 *
 * @example
 * toActionErrorResult(await response.json()); // { success: false, errorCode: ... }
 */
export function toActionErrorResult(body: unknown): ActionErrorResult {
  if (
    typeof body === "object" &&
    body !== null &&
    "errorCode" in body &&
    isErrorCode(body.errorCode)
  ) {
    return body as ActionErrorResult;
  }

  return actionError("common.generic");
}

type ErrorMessageEntry = string | ((params?: ActionErrorParams) => string);

const ERROR_MESSAGES = {
  "common.generic": "Something went wrong. Please try again.",
  "common.invalidRequest": "Invalid request.",
  "auth.rateLimited": "Too many attempts. Please try again later.",
  "auth.invalidInput": "Invalid input.",
  "auth.loginFailed": "Login failed.",
  "auth.signupFailed": "Sign up failed.",
  "auth.passwordResetRequestFailed":
    "Could not send password reset email. Please try again later.",
  "auth.passwordResetFailed":
    "Could not reset password. The link may be invalid or expired.",
  "auth.accessPending": "Your account is pending approval.",
  "auth.accessBlocked": "Your account access is blocked.",
  "auth.forbidden": "You are not allowed to do this.",
  "auth.userNotFound": "User not found.",
  "account.invalidData": "Invalid account data.",
  "account.updateFailed": "Failed to update account.",
  "account.deleteFailed": "Failed to delete account.",
  "account.invalidPassword": "Incorrect password.",
  "theme.invalidData": "Invalid theme.",
  "soundEffects.invalidData": "Invalid sound setting.",
  "attachments.invalidData": "Invalid attachment data.",
  "attachments.uploadFailed": "Failed to upload attachment.",
  "attachments.mimeTypeNotAllowed": "File type is not allowed.",
  "assistant.invalidData": "Invalid assistant message.",
  "assistant.unavailable": "The assistant is temporarily unavailable.",
  "assistant.explanationUnavailable":
    "Couldn't explain this selection. Please try again.",
  "flashcards.invalidData": "Invalid flashcard data.",
  "flashcards.notFound": "Flashcard not found.",
  "flashcards.duplicateFront": "A flashcard with this front already exists.",
  "flashcards.triage.nothingToTriage":
    "Every active card in this folder has already been triaged.",
  "flashcards.triage.unavailable":
    "Couldn't triage these flashcards. Please try again.",
  "flashcards.triage.draftUnavailable":
    "Couldn't draft these cards. Please try again.",
  "flashcards.triage.cardsChanged":
    "These cards changed since triage. Run triage again.",
  "flashcards.review.invalidData": "Invalid review input.",
  "flashcards.review.notFound": "Flashcard not found for review.",
  "flashcards.review.notDue": "This flashcard is not due yet.",
  "flashcards.review.archived": "This flashcard is archived.",
  "flashcards.review.unavailable":
    "Review submission is temporarily unavailable. Try again in a moment.",
  "flashcards.review.undoUnavailable": "This review can no longer be undone.",
  "flashcards.fsrsOptimization.locked":
    "FSRS optimization is already running. Try again in a moment.",
  "flashcards.fsrsOptimization.notEnoughHistory":
    "Not enough review history to optimize FSRS yet.",
  "flashcards.fsrsOptimization.invalidResult":
    "FSRS optimization returned parameters that could not be used.",
  "flashcards.fsrsOptimization.unavailable":
    "FSRS optimization is temporarily unavailable. Try again later.",
  "flashcards.fsrsOptimization.invalidData":
    "Invalid FSRS optimization settings.",
  "flashcards.fsrsOptimization.updateFailed":
    "Failed to update FSRS optimization settings.",
  "flashcards.newCardsPerDay.invalidData": `New cards per day must be a whole number from 0 to ${LIMITS.newCardsPerDayMax}.`,
  "flashcards.newCardsPerDay.updateFailed":
    "Failed to save new cards per day. Try again.",
  "limits.folderLimit": (params) =>
    `System limit reached: you can have up to ${params?.max} folders.`,
  "limits.childFolderLimit": (params) =>
    `System limit reached: a folder can have up to ${params?.max} subfolders.`,
  "limits.folderNestingDepthLimit": (params) =>
    `System limit reached: folders can only be nested up to ${params?.max} levels deep.`,
  "limits.noteLimit": (params) =>
    `System limit reached: you can have up to ${params?.max} notes per folder.`,
  "limits.attachmentSizeLimit": (params) =>
    `File size limit exceeded: maximum ${params?.max} bytes.`,
  "limits.flashcardLimit": (params) =>
    `System limit reached: you can have up to ${params?.max} flashcards per folder.`,
  "limits.aiAssistantPerDay": "Daily limit reached for the assistant.",
  "limits.fileLimit": (params) =>
    `System limit reached: you can have up to ${params?.max} files per folder.`,
  "limits.fileSizeLimit": (params) =>
    `File size limit exceeded: files can be at most ${params?.maxMb} MB.`,
  "limits.fileUploadsPerDay": "Daily file upload limit reached.",
  "limits.quizGenerationsPerDay": "Daily quiz generation limit reached.",
  "files.invalidData": "Invalid file data.",
  "files.notFound": "File not found.",
  "files.unsupportedType": "Only PDF and EPUB files are supported.",
  "files.uploadMissing": "The uploaded file could not be found. Try again.",
  "notes.invalidData": "Invalid note data.",
  "notes.notFound": "Note not found.",
  "quizzes.invalidData": "Invalid quiz data.",
  "quizzes.notFound": "Quiz not found.",
  "quizzes.questionNotFound": "This question was already removed.",
  "quizzes.lastQuestion":
    "A quiz needs at least one question. Delete the quiz instead.",
  "quizzes.materialChanged":
    "Some selected notes or PDFs changed or moved. Reload the page and try again.",
  "quizzes.materialEmpty": "The selected material has no text to quiz on.",
  "quizzes.materialTooLarge": (params) =>
    `The selected material is too long. Select at most ${params?.max} characters.`,
  "quizzes.generationFailed": "Couldn't generate a quiz. Please try again.",
  "quizzes.gradeUnavailable": "Couldn't check this answer. Please try again.",
  "documents.invalidData": "Invalid document data.",
  "folders.invalidData": "Invalid folder data.",
  "folders.notFound": "Folder not found.",
  "folders.duplicateName": "A folder with this name already exists.",
  "folders.cannotMoveIntoSelf": "A folder cannot be moved into itself.",
  "folders.wouldCreateCycle":
    "This move would create a circular folder hierarchy.",
} satisfies Record<string, ErrorMessageEntry>;

/** Every code an `ActionErrorResult` may carry; each has a message. */
export type ErrorCode = keyof typeof ERROR_MESSAGES;

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === "string" && Object.hasOwn(ERROR_MESSAGES, value);
}

export function getActionErrorMessage(
  key: ErrorCode,
  values?: ActionErrorParams,
): string {
  // Untyped bodies are checked by `toActionErrorResult`; this keeps a code
  // that still slips through from rendering as an empty message.
  if (!isErrorCode(key)) {
    return ERROR_MESSAGES["common.generic"];
  }
  const entry: ErrorMessageEntry = ERROR_MESSAGES[key];
  return typeof entry === "function" ? entry(values) : entry;
}

export function resolveActionErrorMessage(error: ActionErrorResult): string {
  return getActionErrorMessage(error.errorCode, error.errorParams);
}
