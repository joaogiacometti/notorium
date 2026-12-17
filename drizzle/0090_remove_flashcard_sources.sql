ALTER TABLE "flashcard" DROP CONSTRAINT "flashcard_source_note_id_note_id_fk";
--> statement-breakpoint
DROP INDEX "flashcard_sourceNoteId_idx";--> statement-breakpoint
ALTER TABLE "flashcard" DROP COLUMN "source_note_id";