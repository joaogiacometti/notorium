"use client";

import { readPdfPageText } from "@/components/pdfs/pdf-text";
import { PDF_WORKER_SRC } from "@/components/pdfs/pdf-worker";

/** Inclusive 1-based page bounds for extracting part of a PDF. */
export interface PdfPageRange {
  from?: number;
  to?: number;
}

/**
 * The selectable text of a PDF (all pages or an inclusive page range), read
 * in the browser with pdf.js, pages separated by a blank line. Stops reading
 * once past `maxChars` or when `signal` aborts. Empty for a scanned PDF
 * without a text layer.
 *
 * @example const text = await extractPdfText(url, 200_000, { from: 1, to: 30 }, signal);
 */
export async function extractPdfText(
  url: string,
  maxChars: number,
  range?: PdfPageRange,
  signal?: AbortSignal,
): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  const loading = pdfjs.getDocument({ url });
  const abort = () => void loading.destroy();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const document = await loading.promise;
    const startPage = Math.max(
      1,
      Math.min(Math.trunc(range?.from ?? 1), document.numPages),
    );
    const endPage = Math.max(
      startPage,
      Math.min(Math.trunc(range?.to ?? document.numPages), document.numPages),
    );
    const pages: string[] = [];
    let length = 0;
    for (
      let pageNumber = startPage;
      pageNumber <= endPage && length <= maxChars && !signal?.aborted;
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
    signal?.removeEventListener("abort", abort);
    void loading.destroy();
  }
}
