import type { ConceptMapEntity } from "@/features/concept-maps/types";
import type { FileEntity } from "@/features/files/types";
import type { FlashcardEntity } from "@/features/flashcards/types";
import type { NoteEntity } from "@/features/notes/types";
import type { QuizEntity } from "@/features/quizzes/types";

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

type SearchQuizResult = Pick<QuizEntity, "id" | "title" | "folderId"> & {
  folderName: string;
};

type SearchConceptMapResult = Pick<
  ConceptMapEntity,
  "id" | "title" | "folderId"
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
  quizzes: SearchQuizResult[];
  conceptMaps: SearchConceptMapResult[];
  flashcards: SearchFlashcardResult[];
};
