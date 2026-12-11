"use client";

import { readPdfPageText } from "@/components/pdfs/pdf-text";
import { PDF_WORKER_SRC } from "@/components/pdfs/pdf-worker";

/**
 * The selectable text of a whole PDF, read in the browser with pdf.js, pages
 * separated by a blank line. Stops reading once past `maxChars`, for callers
 * that refuse longer text anyway. Empty for a scanned PDF without a text layer.
 *
 * @example const text = await extractPdfText(url, 200_000);
 */
export async function extractPdfText(
  url: string,
  maxChars: number,
): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  const loading = pdfjs.getDocument({ url });
  try {
    const document = await loading.promise;
    const pages: string[] = [];
    let length = 0;
    for (
      let pageNumber = 1;
      pageNumber <= document.numPages && length <= maxChars;
      pageNumber++
    ) {
      const text = await readPdfPageText(document, pageNumber);
      if (text) {
        pages.push(text);
        length += text.length + 2;
      }
    }
    return pages.join("\n\n");
  } finally {
    void loading.destroy();
  }
}
