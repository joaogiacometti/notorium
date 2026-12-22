const KEPT_FILES_CACHE = "notorium-reading-files";

// Missing where the browser offers no storage: an insecure origin, or a user
// who blocks site data. The HTTP cache is then the only copy there can be.
async function openKeptFiles(): Promise<Cache | null> {
  try {
    return await caches.open(KEPT_FILES_CACHE);
  } catch {
    return null;
  }
}

/**
 * Downloads a file to read, whole, and keeps a copy in this browser. Every
 * open asks the server first, which checks the session and the owner and
 * answers 304 when the copy is still current. The HTTP cache alone isn't
 * enough: browsers cap the size of each entry, some at a few megabytes, and
 * download anything larger on every open. Retry replaces a copy that may be
 * broken.
 *
 * @example const bytes = await (await fetchReadingFile(fileUrl)).arrayBuffer();
 */
export async function fetchReadingFile(
  url: string,
  attempt = 0,
  signal?: AbortSignal,
): Promise<Response> {
  const keptFiles = await openKeptFiles();
  // A copy the browser can't read back is downloaded again.
  const kept =
    attempt > 0
      ? undefined
      : await keptFiles?.match(url).catch(() => undefined);
  const etag = kept?.headers.get("etag");
  const httpCache = attempt > 0 ? "reload" : "default";
  const response = await fetch(url, {
    // One copy is enough.
    cache: keptFiles ? "no-store" : httpCache,
    headers: etag ? { "If-None-Match": etag } : undefined,
    signal,
  });
  if (kept && response.status === 304) return kept;
  if (response.status === 404) await keptFiles?.delete(url);
  if (response.status !== 200) throw new Error("Could not download file");
  // Not awaited, so reading starts right away. A full disk or a download cut
  // short keeps nothing.
  keptFiles?.put(url, response.clone()).catch(() => {});
  return response;
}

/** Deletes every kept file, for when the user leaves this browser. */
export async function forgetReadingFiles(): Promise<void> {
  try {
    await caches.delete(KEPT_FILES_CACHE);
  } catch {}
}
