"use client";

import { LazyEpubReader } from "@/components/epubs/lazy-epub-reader";
import { ReaderDetail } from "@/components/reader/reader-detail";
import type { FileEntity } from "@/features/files/types";

type EpubDetailRecord = Pick<
  FileEntity,
  | "id"
  | "title"
  | "folderId"
  | "fileName"
  | "blobPathname"
  | "lastLocation"
  | "progress"
>;

interface EpubDetailProps {
  book: EpubDetailRecord;
  folderName: string;
}

export function EpubDetail({ book, folderName }: Readonly<EpubDetailProps>) {
  return (
    <ReaderDetail
      file={book}
      folderName={folderName}
      renderReader={(surface) => (
        <LazyEpubReader
          fileId={book.id}
          title={book.title}
          folderPath={folderName}
          initialLocation={book.lastLocation}
          initialProgress={book.progress}
          {...surface}
        />
      )}
    />
  );
}
