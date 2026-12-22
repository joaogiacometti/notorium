// Builds small EPUB 3 books for tests: an uncompressed zip with a package
// document, a navigation document (table of contents and, optionally, print
// page numbers), and one XHTML file per chapter.

import { crc32 } from "node:zlib";

export interface EpubFixtureChapter {
  title: string;
  paragraphs: string[];
  /** Extra markup appended to the chapter body, used as given. */
  extraBody?: string;
}

export interface EpubFixtureOptions {
  title?: string;
  chapters: EpubFixtureChapter[];
  /** A stylesheet file every chapter links to. */
  css?: string;
  /** Marks each chapter's first paragraph as a numbered print page. */
  printPages?: boolean;
  /** Pre-paginated (fixed layout), like comics and picture books. */
  fixedLayout?: boolean;
  /** Encrypts the chapters with a key the reader does not have. */
  drm?: boolean;
}

const encoder = new TextEncoder();

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function chapterXhtml(
  chapter: EpubFixtureChapter,
  index: number,
  options: EpubFixtureOptions,
): string {
  const stylesheet = options.css
    ? '<link rel="stylesheet" type="text/css" href="book.css"/>'
    : "";
  const pageMark = options.printPages
    ? `<span epub:type="pagebreak" id="page${index + 1}" title="${index + 1}"/>`
    : "";
  const paragraphs = chapter.paragraphs
    .map((text) => `<p>${escapeXml(text)}</p>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${escapeXml(chapter.title)}</title>${stylesheet}</head><body>${pageMark}<h1 id="c${index + 1}">${escapeXml(chapter.title)}</h1>${paragraphs}${chapter.extraBody ?? ""}</body></html>`;
}

function navXhtml(options: EpubFixtureOptions): string {
  const toc = options.chapters
    .map(
      (chapter, index) =>
        `<li><a href="c${index + 1}.xhtml#c${index + 1}">${escapeXml(chapter.title)}</a></li>`,
    )
    .join("");
  const pages = options.printPages
    ? `<nav epub:type="page-list"><ol>${options.chapters
        .map(
          (_, index) =>
            `<li><a href="c${index + 1}.xhtml#page${index + 1}">${index + 1}</a></li>`,
        )
        .join("")}</ol></nav>`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head><body><nav epub:type="toc"><ol>${toc}</ol></nav>${pages}</body></html>`;
}

function packageOpf(options: EpubFixtureOptions): string {
  const items = options.chapters
    .map(
      (_, index) =>
        `<item id="c${index + 1}" href="c${index + 1}.xhtml" media-type="application/xhtml+xml"/>`,
    )
    .join("");
  const spine = options.chapters
    .map((_, index) => `<itemref idref="c${index + 1}"/>`)
    .join("");
  const stylesheet = options.css
    ? '<item id="css" href="book.css" media-type="text/css"/>'
    : "";
  const layout = options.fixedLayout
    ? '<meta property="rendition:layout">pre-paginated</meta>'
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:00000000-0000-4000-8000-000000000000</dc:identifier><dc:title>${escapeXml(options.title ?? "Untitled")}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta>${layout}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${stylesheet}${items}</manifest><spine>${spine}</spine></package>`;
}

function encryptionXml(options: EpubFixtureOptions): string {
  const data = options.chapters
    .map(
      (_, index) =>
        `<enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="OEBPS/c${index + 1}.xhtml"/></enc:CipherData></enc:EncryptedData>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">${data}</encryption>`;
}

/**
 * @example const bytes = buildEpubFixture({ title: "Origin", chapters: [{ title: "One", paragraphs: ["Text"] }] });
 */
export function buildEpubFixture(options: EpubFixtureOptions): Uint8Array {
  const files: [string, string][] = [
    ["mimetype", "application/epub+zip"],
    [
      "META-INF/container.xml",
      '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
    ],
    ["OEBPS/content.opf", packageOpf(options)],
    ["OEBPS/nav.xhtml", navXhtml(options)],
    ...options.chapters.map((chapter, index): [string, string] => [
      `OEBPS/c${index + 1}.xhtml`,
      chapterXhtml(chapter, index, options),
    ]),
  ];
  if (options.css) files.push(["OEBPS/book.css", options.css]);
  if (options.drm) {
    files.push(["META-INF/encryption.xml", encryptionXml(options)]);
  }
  return storedZip(files.map(([name, text]) => [name, encoder.encode(text)]));
}

// A zip whose entries are stored uncompressed; `mimetype` must come first.
function storedZip(entries: [string, Uint8Array][]): Uint8Array {
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of entries) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(data);
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    locals.push(local);
    centrals.push(central);
    offset += local.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const parts = [...locals, ...centrals, end];
  const zip = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}
