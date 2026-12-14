/**
 * Checks whether an active drag carries external OS files rather than an
 * internal tree item. During `dragover`, browsers hide `dataTransfer.files`
 * and expose only `types`.
 */
export function hasDraggedFiles(
  dataTransfer: Pick<DataTransfer, "types"> | null,
): boolean {
  if (!dataTransfer?.types) {
    return false;
  }
  return Array.from(dataTransfer.types).includes("Files");
}

/** Extracts dropped OS files from a `drop` event's data transfer. */
export function getDroppedFiles(
  dataTransfer: Pick<DataTransfer, "files"> | null,
): File[] {
  if (!dataTransfer?.files) {
    return [];
  }
  return Array.from(dataTransfer.files);
}
