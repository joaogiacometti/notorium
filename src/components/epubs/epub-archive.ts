// Reading an EPUB's zip in the browser, before foliate-js renders it: the
// title for the upload form and whether the book is DRM-protected.

const CONTAINER_PATH = "META-INF/container.xml";
const ENCRYPTION_PATH = "META-INF/encryption.xml";
// Adobe ADEPT and Apple FairPlay ship these with protected books.
const DRM_RIGHTS_PATHS = ["META-INF/rights.xml", "META-INF/sinf.xml"];
// Font obfuscation (IDPF and Adobe) is allowed by the EPUB standard and
// undone by foliate-js; anything else encrypted needs a key we never have.
const FONT_OBFUSCATION = new Set([
  "http://www.idpf.org/2008/embedding",
  "http://ns.adobe.com/pdf/enc#RC",
]);
const XML_ENCRYPTION_NS = "http://www.w3.org/2001/04/xmlenc#";
const DUBLIN_CORE_NS = "http://purl.org/dc/elements/1.1/";

/** An opened EPUB zip, in the shape foliate-js's EPUB loader expects. */
export interface EpubArchive {
  has(name: string): boolean;
  loadText(name: string): Promise<string | null> | null;
  loadBlob(name: string, type?: string): Promise<Blob | null> | null;
  getSize(name: string): number;
}

/** The book is DRM-protected, so it cannot be opened. */
export class EpubDrmError extends Error {}

/**
 * Opens a zip without loading every entry into memory.
 * @example const archive = await openEpubArchive(blob);
 */
export async function openEpubArchive(blob: Blob): Promise<EpubArchive> {
  const { configure, ZipReader, BlobReader, TextWriter, BlobWriter } =
    await import("foliate-js/vendor/zip.js");
  // Workers would need a looser Content Security Policy for little gain.
  configure({ useWebWorkers: false });
  const entries = await new ZipReader(new BlobReader(blob)).getEntries();
  const byName = new Map(entries.map((entry) => [entry.filename, entry]));
  return {
    has: (name) => byName.has(name),
    loadText: (name) => byName.get(name)?.getData(new TextWriter()) ?? null,
    loadBlob: (name, type) =>
      byName.get(name)?.getData(new BlobWriter(type)) ?? null,
    getSize: (name) => byName.get(name)?.uncompressedSize ?? 0,
  };
}

function parseXml(text: string | null): Document | null {
  if (!text) return null;
  const doc = new DOMParser().parseFromString(text, "application/xml");
  return doc.querySelector("parsererror") ? null : doc;
}

/**
 * Whether an `encryption.xml` encrypts anything beyond obfuscated fonts.
 * @example encryptsContent(xml); // true for Adobe ADEPT books
 */
export function encryptsContent(encryptionXml: string | null): boolean {
  const doc = parseXml(encryptionXml);
  if (!doc) return false;
  return Array.from(
    doc.getElementsByTagNameNS(XML_ENCRYPTION_NS, "EncryptionMethod"),
  ).some(
    (method) => !FONT_OBFUSCATION.has(method.getAttribute("Algorithm") ?? ""),
  );
}

/**
 * Throws `EpubDrmError` for a DRM-protected book.
 * @example await assertNoDrm(archive);
 */
export async function assertNoDrm(archive: EpubArchive): Promise<void> {
  if (DRM_RIGHTS_PATHS.some((path) => archive.has(path))) {
    throw new EpubDrmError("This book is DRM-protected");
  }
  if (encryptsContent(await archive.loadText(ENCRYPTION_PATH))) {
    throw new EpubDrmError("This book is DRM-protected");
  }
}

/**
 * The title an EPUB declares for itself: its main `dc:title`, else the first.
 * @example readPackageTitle(opfXml); // "On the Origin of Species"
 */
export function readPackageTitle(opfXml: string | null): string | null {
  const doc = parseXml(opfXml);
  if (!doc) return null;
  const titles = Array.from(
    doc.getElementsByTagNameNS(DUBLIN_CORE_NS, "title"),
  );
  const mainIds = new Set(
    Array.from(doc.getElementsByTagName("meta"))
      .filter(
        (meta) =>
          meta.getAttribute("property") === "title-type" &&
          meta.textContent?.trim() === "main",
      )
      .map((meta) => meta.getAttribute("refines")?.replace(/^#/, "")),
  );
  const main =
    titles.find((title) => mainIds.has(title.getAttribute("id") ?? "")) ??
    titles[0];
  const text = main?.textContent?.replace(/\s+/g, " ").trim();
  return text || null;
}

/**
 * The title inside a picked EPUB file, or null when it has none or the file
 * cannot be read as an EPUB.
 *
 * @example await readEpubTitle(file); // "On the Origin of Species"
 */
export async function readEpubTitle(file: Blob): Promise<string | null> {
  try {
    const archive = await openEpubArchive(file);
    const container = parseXml(await archive.loadText(CONTAINER_PATH));
    const packagePath = container
      ?.getElementsByTagName("rootfile")[0]
      ?.getAttribute("full-path");
    if (!packagePath) return null;
    return readPackageTitle(await archive.loadText(packagePath));
  } catch {
    return null;
  }
}
