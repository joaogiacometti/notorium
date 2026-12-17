/**
 * Builds a valid PDF with `pageCount` blank Letter pages, small enough to
 * upload in a single request.
 *
 * @example await input.setInputFiles({ name: "book.pdf", mimeType: "application/pdf", buffer: buildBlankPdf(3) });
 */
export function buildBlankPdf(pageCount: number): Buffer {
  return buildPdf(Array.from({ length: pageCount }, () => null));
}

/**
 * Builds a PDF whose pages hold selectable text: one Letter page per entry,
 * each line drawn in the standard Helvetica font, so pdf.js reads it back
 * without embedded font data. Lines must be ASCII.
 *
 * @example buildTextPdf([["Chapter one", "Plants absorb light."], ["Chapter two"]]);
 */
export function buildTextPdf(
  pages: readonly (readonly string[])[],
  minimumStreamBytes = 0,
): Buffer {
  return buildPdf(
    pages.map((lines) => textContentStream(lines).padEnd(minimumStreamBytes)),
  );
}

// Objects 1 and 2 are the catalog and page tree, 3 the shared font; each page
// follows with its content stream, if it has one, right after it.
function buildPdf(pageContents: readonly (string | null)[]): Buffer {
  const pageObjects: string[][] = [];
  let nextId = 4;
  const pageIds = pageContents.map((content) => {
    const pageId = nextId;
    nextId += content === null ? 1 : 2;
    pageObjects.push(
      content === null
        ? ["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>"]
        : [
            `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId + 1} 0 R >>`,
            `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
          ],
    );
    return pageId;
  });
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...pageObjects.flat(),
  ];
  return Buffer.from(serializePdf(objects), "latin1");
}

function textContentStream(lines: readonly string[]): string {
  const shown = lines
    .map((line) => `(${line.replaceAll(/[\\()]/g, "\\$&")}) Tj`)
    .join(" T* ");
  return `BT /F1 12 Tf 16 TL 72 720 Td ${shown} ET`;
}

function serializePdf(objects: string[]): string {
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xrefOffset = body.length;
  const xrefRows = offsets
    .map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`)
    .join("");
  return `${body}xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${xrefRows}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
}
