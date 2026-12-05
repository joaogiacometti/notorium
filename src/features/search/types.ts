import type { FileEntity } from "@/features/files/types";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type { NoteEntity } from "@/features/notes/types";

type SearchNoteResult = Pick<
  NoteEntity,
  "id" | "title" | "content" | "folderId"
> & {
  folderName: string;
};

type SearchFileResult = Pick<
  FileEntity,
  "id" | "title" | "folderId" | "type"
> & {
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
  files: SearchFileResult[];
  flashcards: SearchFlashcardResult[];
};
