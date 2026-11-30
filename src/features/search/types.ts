import type { FlashcardEntity } from "@/features/flashcards/types";
import type { NoteEntity } from "@/features/notes/types";
import type { PdfDocumentEntity } from "@/features/pdfs/types";

type SearchNoteResult = Pick<
  NoteEntity,
  "id" | "title" | "content" | "folderId"
> & {
  folderName: string;
};

type SearchPdfResult = Pick<PdfDocumentEntity, "id" | "title" | "folderId"> & {
  folderName: string;
};

type SearchFlashcardResult = Pick<
  FlashcardEntity,
  "id" | "front" | "back" | "folderId"
> & {
  folderName: string;
  folderPath: string;
};

export type SearchData = {
  notes: SearchNoteResult[];
  pdfs: SearchPdfResult[];
  flashcards: SearchFlashcardResult[];
};
