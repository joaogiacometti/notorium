/**
 * Model text trimmed and cut to `max` characters, ending in an ellipsis when
 * cut. Triage clips rather than rejects, so one long field never loses a run.
 *
 * @example
 * clipModelText(item.reason, LIMITS.flashcardTriageReasonMaxChars);
 */
export function clipModelText(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}
