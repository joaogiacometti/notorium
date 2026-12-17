/**
 * The letter a chord names. The typed character wins, so other layouts match
 * their key labels; when Alt turns it into something else (macOS Option dead
 * keys), the physical key decides.
 *
 * @example getChordKey("∑", "KeyW"); // "w"
 */
export function getChordKey(key: string, code: string): string {
  if (/^[a-z]$/i.test(key)) {
    return key.toLowerCase();
  }
  return /^Key([A-Z])$/.exec(code)?.[1]?.toLowerCase() ?? "";
}
