import { assertNoDrm, openEpubArchive } from "@/components/epubs/epub-archive";
import {
  isSanitizedBookType,
  sanitizeBookCss,
  sanitizeBookMarkup,
} from "@/components/epubs/epub-sanitize";

interface LoadEventDetail {
  isScript: boolean;
  allow: boolean | Promise<boolean>;
}

interface DataEventDetail {
  type: string;
  data: unknown;
}

/**
 * Keeps scripts out of a book: script files are never loaded, and every
 * chapter, SVG, and stylesheet is cleaned before foliate-js turns it into the
 * `blob:` URL a frame loads.
 */
function protectBook(book: FoliateBook): void {
  const target = book.transformTarget;
  if (!target) throw new Error("foliate-js no longer exposes book resources");
  target.addEventListener("load", (event) => {
    const detail = (event as CustomEvent<LoadEventDetail>).detail;
    if (detail.isScript) detail.allow = false;
  });
  target.addEventListener("data", (event) => {
    const detail = (event as CustomEvent<DataEventDetail>).detail;
    const { type } = detail;
    if (!isSanitizedBookType(type)) return;
    detail.data = Promise.resolve(detail.data).then((data) => {
      if (typeof data !== "string") return data;
      return type === "text/css"
        ? sanitizeBookCss(data)
        : sanitizeBookMarkup(data, type);
    });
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
