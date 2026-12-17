/** Readers share the browser's private HTTP cache. Retry replaces a potentially
 * broken copy. The caller consumes the whole response as a Blob or ArrayBuffer. */
export async function fetchReadingFile(
  url: string,
  attempt = 0,
  signal?: AbortSignal,
) {
  const response = await fetch(url, {
    cache: attempt > 0 ? "reload" : "default",
    signal,
  });
  if (response.status !== 200) throw new Error("Could not download file");
  return response;
}
