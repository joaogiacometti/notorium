/**
 * Model text trimmed and cut to `max` characters, ending in an ellipsis when
 * cut. Clipping rather than rejecting keeps one long field from failing a
 * whole model run.
 *
 * @example
 * clipModelText(item.reason, LIMITS.flashcardTriageReasonMaxChars);
 */
export function clipModelText(text: string, max: number): string {
  const trimmed = text.trim();
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}
