"use client";

import { LazyPdfReader } from "@/components/pdfs/lazy-pdf-reader";
import { ReaderDetail } from "@/components/reader/reader-detail";
import type { FileEntity } from "@/features/files/types";

type PdfDetailRecord = Pick<
  FileEntity,
  "id" | "title" | "folderId" | "fileName" | "blobPathname" | "lastPage"
>;

interface PdfDetailProps {
  pdf: PdfDetailRecord;
  folderName: string;
}

export function PdfDetail({ pdf, folderName }: Readonly<PdfDetailProps>) {
  return (
    <ReaderDetail
      file={pdf}
      folderName={folderName}
      renderReader={(surface) => (
        <LazyPdfReader
          pdfId={pdf.id}
          title={pdf.title}
          folderPath={folderName}
          initialPage={pdf.lastPage}
          {...surface}
        />
      )}
    />
  );
}
