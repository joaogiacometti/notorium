import { buildEpubFixture, type EpubFixtureOptions } from "@/test/epub-fixture";

/**
 * Builds a small EPUB to upload, with one XHTML file per chapter.
 *
 * @example await input.setInputFiles({ name: "book.epub", mimeType: "application/epub+zip", buffer: buildEpub({ chapters }) });
 */
export function buildEpub(options: EpubFixtureOptions): Buffer {
  return Buffer.from(buildEpubFixture(options));
}
