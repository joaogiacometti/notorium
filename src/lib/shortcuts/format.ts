import { getShortcutById, type Shortcut } from "@/lib/shortcuts/registry";

const SHORTCUT_KEY_LABELS: Record<string, string> = {
  cmd: "⌘",
  meta: "⌘",
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  enter: "Enter",
  space: "Space",
  escape: "Esc",
  tab: "Tab",
  delete: "Del",
  backspace: "Backspace",
  f10: "F10",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
  pageup: "Page Up",
  pagedown: "Page Down",
};

/**
 * Format a "keys" chord for display: `cmd+shift+z` → `⌘ + Shift + z`.
 *
 * @example
 * formatShortcutKeys(["ctrl+k"]); // ["Ctrl + k"]
 */
export function formatShortcutKeys(keys: string[], isMac = false): string[] {
  return keys.map((chord) =>
    chord
      .split("+")
      .map((part) =>
        part === "alt" && isMac ? "⌥" : (SHORTCUT_KEY_LABELS[part] ?? part),
      )
      .join(" + "),
  );
}

/**
 * Display strings for a shortcut: typed triggers stay verbatim, key chords
 * are platform-formatted.
 *
 * @example
 * displayShortcutKeys(slashTableShortcut); // ["/table"]
 */
export function displayShortcutKeys(
  shortcut: Shortcut,
  isMac = false,
): string[] {
  return shortcut.kind === "typed"
    ? shortcut.keys
    : formatShortcutKeys(shortcut.keys, isMac);
}

const hasModifier = (chord: string, modifier: "cmd" | "meta" | "ctrl") =>
  chord.split("+").includes(modifier);

/**
 * A two-chord pair that only differs by Cmd vs Ctrl, e.g.
 * `["cmd+k", "ctrl+k"]`. Such pairs are platform variants of one binding, not
 * genuine alternatives like `["enter", "space"]`.
 */
function isPlatformChordPair(keys: string[]): boolean {
  if (keys.length !== 2) {
    return false;
  }
  const [first, second] = keys;
  const firstMeta = hasModifier(first, "cmd") || hasModifier(first, "meta");
  const secondMeta = hasModifier(second, "cmd") || hasModifier(second, "meta");
  return (
    (firstMeta && hasModifier(second, "ctrl")) ||
    (secondMeta && hasModifier(first, "ctrl"))
  );
}

/**
 * Display strings for a shortcut, collapsing Cmd/Ctrl platform pairs to the
 * single chord that matches the user's OS so the help dialog never shows both.
 * Genuine alternatives (`enter`/`space`) and typed triggers are kept intact.
 *
 * @example
 * resolvePlatformShortcutKeys(searchShortcut, true); // ["⌘ + k"]
 * resolvePlatformShortcutKeys(searchShortcut, false); // ["Ctrl + k"]
 */
export function resolvePlatformShortcutKeys(
  shortcut: Shortcut,
  isMac: boolean,
): string[] {
  if (shortcut.kind === "typed" || !isPlatformChordPair(shortcut.keys)) {
    return displayShortcutKeys(shortcut, isMac);
  }
  const chord = shortcut.keys.find((candidate) =>
    isMac
      ? hasModifier(candidate, "cmd") || hasModifier(candidate, "meta")
      : hasModifier(candidate, "ctrl"),
  );
  return formatShortcutKeys(chord ? [chord] : shortcut.keys, isMac);
}

/**
 * A registered shortcut's key as a tooltip shows it on this platform, or
 * undefined when the id is not registered.
 *
 * @example shortcutLabel("flashcard-speak-front", false); // "Alt + s"
 */
export function shortcutLabel(id: string, isMac: boolean): string | undefined {
  const shortcut = getShortcutById(id);
  return shortcut ? resolvePlatformShortcutKeys(shortcut, isMac)[0] : undefined;
}
