import { assertNoDrm, openEpubArchive } from "@/components/epubs/epub-archive";

const XHTML = "application/xhtml+xml";
const HTML = "text/html";

/**
 * What a chapter may load, on top of the app's own policy
 * (src/lib/server/content-security-policy.ts), which its frame inherits:
 * files packed in the book, which foliate-js points at `blob:` URLs, and the
 * reader's fonts. No scripts, frames, forms, or remote files.
 */
const CHAPTER_POLICY = [
  "default-src 'none'",
  "style-src 'unsafe-inline' blob:",
  "img-src blob: data:",
  "media-src blob: data:",
  "font-src 'self' blob: data:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

interface DataEventDetail {
  type: string;
  data: unknown;
}

/**
 * A chapter's markup with its policy added.
 * @example restrictChapter(xhtml, "application/xhtml+xml");
 */
export function restrictChapter(
  markup: string,
  type: typeof XHTML | typeof HTML,
): string {
  const doc = new DOMParser().parseFromString(markup, type);
  const policy = doc.createElement("meta");
  policy.httpEquiv = "Content-Security-Policy";
  policy.content = CHAPTER_POLICY;
  // Browsers accept a policy only in the head, and it covers what follows it.
  if (!doc.head) doc.documentElement.prepend(doc.createElement("head"));
  doc.head.prepend(policy);
  return type === HTML
    ? `<!DOCTYPE html>${doc.documentElement.outerHTML}`
    : new XMLSerializer().serializeToString(doc);
}

/** Restricts every chapter as foliate-js loads it. */
function protectBook(book: FoliateBook): void {
  if (!book.transformTarget) {
    throw new Error("foliate-js no longer exposes book resources");
  }
  book.transformTarget.addEventListener("data", (event) => {
    const detail = (event as CustomEvent<DataEventDetail>).detail;
    const { type } = detail;
    if (type !== XHTML && type !== HTML) return;
    detail.data = Promise.resolve(detail.data).then((data) =>
      typeof data === "string" ? restrictChapter(data, type) : data,
    );
  });
}

/**
 * Opens an EPUB for foliate-js to render. Throws `EpubDrmError` for a
 * protected book and another error for a file that is not a readable EPUB.
 *
 * @example const book = await openEpubBook(await response.blob());
 */
export async function openEpubBook(blob: Blob): Promise<FoliateBook> {
  const archive = await openEpubArchive(blob);
  await assertNoDrm(archive);
  const { EPUB } = await import("foliate-js/epub.js");
  const book = await new EPUB(archive).init();
  protectBook(book);
  return book;
}
