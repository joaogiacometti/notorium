/**
 * Path segments as folder pickers split them.
 * @example folderPathSegments("CS :: OOP"); // ["CS", "OOP"]
 */
export function folderPathSegments(path: string): string[] {
  return path.split("::").map((segment) => segment.trim());
}

/**
 * Formats a stored `::` folder path for compact display.
 * @example formatFolderPath("CS::AI::Search"); // "CS › AI › Search"
 */
export function formatFolderPath(path: string): string {
  return path.replaceAll("::", " › ");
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

/**
 * A path typed in a folder picker, in stored `::` form. Paths display as
 * "a › b", so "›", ">" and a spaced " / " separate names too, while a "/"
 * inside a name (TCP/IP) stays.
 * @example typedFolderPath("CS › OOP"); // "CS::OOP"
 */
export function typedFolderPath(query: string): string {
  return folderPathSegments(
    query.trim().replaceAll(/\s*[›>]\s*|\s+\/\s+/g, "::"),
  ).join("::");
}

const TYPED_PATH_SEPARATOR = /\s*[›>/]\s*/g;

/**
 * Whether a stored `::` path matches a folder picker query, ignoring case.
 * Paths display as "a › b", so "::", "›", ">" or "/" between typed names
 * splits the query into parts matched level by level from the root; a name
 * that contains "/" still matches as typed.
 * @example folderPathMatchesQuery("ML::classifiers", "m / class"); // true
 */
export function folderPathMatchesQuery(path: string, query: string): boolean {
  const normalizedPath = path.toLowerCase();
  const normalizedQuery = query.trim().toLowerCase();
  if (normalizedPath.includes(normalizedQuery)) return true;

  const querySegments = normalizedQuery
    .replaceAll(TYPED_PATH_SEPARATOR, "::")
    .split("::");
  if (querySegments.length === 1) return false;
  const pathSegments = normalizedPath.split("::");
  return querySegments.every(
    (segment, index) =>
      segment.length === 0 || pathSegments[index]?.includes(segment),
  );
}
