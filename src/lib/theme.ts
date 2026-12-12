export const validThemes = ["system", "light", "dark", "halloween"] as const;

export const themeStorageKey = "theme";

export type AppTheme = (typeof validThemes)[number];
export type ResolvedAppTheme = Exclude<AppTheme, "system">;

export const themeChromeColorById: Record<ResolvedAppTheme, string> = {
  light: "#fafafa",
  dark: "#0a0a0a",
  halloween: "#140c18",
};

export const defaultThemeChromeColor = themeChromeColorById.dark;

export const appThemes: Set<AppTheme> = new Set(validThemes);

export function isAppTheme(value: string | undefined): value is AppTheme {
  return value !== undefined && appThemes.has(value as AppTheme);
}

/**
 * Resolve the browser/PWA chrome color for the selected app theme.
 *
 * @example
 * resolveThemeChromeColor("system", "dark")
 */
export function resolveThemeChromeColor(
  selectedTheme: string | undefined,
  resolvedTheme: string | undefined,
): string {
  const themeId = selectedTheme === "system" ? resolvedTheme : selectedTheme;
  if (!isAppTheme(themeId) || themeId === "system") {
    return defaultThemeChromeColor;
  }

  return themeChromeColorById[themeId];
}

/**
 * Resolve the stored theme without next-themes, for pages rendered outside
 * the root layout. "system" or no stored value follows the OS.
 */
export function resolveStoredTheme(): ResolvedAppTheme {
  let stored: string | undefined;
  try {
    stored = window.localStorage.getItem(themeStorageKey) ?? undefined;
  } catch {}
  if (isAppTheme(stored) && stored !== "system") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function clearStoredTheme() {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(themeStorageKey);
  } catch {}
}
