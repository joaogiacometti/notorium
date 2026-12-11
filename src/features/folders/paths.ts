/**
 * Path segments as folder pickers split them.
 * @example folderPathSegments("CS :: OOP"); // ["CS", "OOP"]
 */
export function folderPathSegments(path: string): string[] {
  return path.split("::").map((segment) => segment.trim());
}

/**
 * Formats a stored `::` folder path for compact display.
 * @example formatFolderPath("CS::AI::Search"); // "CS / AI / Search"
 */
export function formatFolderPath(path: string): string {
  return path.replaceAll("::", " / ");
}

/**
 * The folder matching a path, ignoring case, as folder pickers compare names.
 * @example findFolderByPath(folders, "cs::oop")?.path; // "CS::OOP"
 */
export function findFolderByPath<Folder extends { path: string }>(
  folders: readonly Folder[],
  path: string,
): Folder | undefined {
  const wanted = path.toLowerCase();
  return folders.find((folder) => folder.path.toLowerCase() === wanted);
}
