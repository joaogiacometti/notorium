/** The pdf.js worker script, shared by every module that loads PDFs. */
export const PDF_WORKER_SRC = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();
