// Reader view settings are remembered per device, across documents of a
// format. Storage can be unavailable (private browsing, blocked site data);
// the setting then works for the open reader only.

/**
 * @example readDeviceSetting("notorium:pdf-zoom"); // "width" | null
 */
export function readDeviceSetting(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * @example writeDeviceSetting("notorium:pdf-zoom", "width");
 */
export function writeDeviceSetting(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value);
  } catch {
    // Kept for this reader only.
  }
}
