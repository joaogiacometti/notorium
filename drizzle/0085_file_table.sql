CREATE TYPE "public"."file_type" AS ENUM('pdf');--> statement-breakpoint
ALTER TABLE "pdf_document" RENAME TO "file";--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "pdf_document_blob_pathname_unique";--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "pdf_document_folder_id_folder_id_fk";
--> statement-breakpoint
ALTER TABLE "file" DROP CONSTRAINT "pdf_document_user_id_user_id_fk";
--> statement-breakpoint
DROP INDEX "pdf_document_folderId_idx";--> statement-breakpoint
DROP INDEX "pdf_document_userId_idx";--> statement-breakpoint
DROP INDEX "pdf_document_userId_updatedAt_idx";--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "type" "file_type" DEFAULT 'pdf' NOT NULL;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_folder_id_folder_id_fk" FOREIGN KEY ("folder_id") REFERENCES "public"."folder"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "file_folderId_idx" ON "file" USING btree ("folder_id");--> statement-breakpoint
CREATE INDEX "file_userId_idx" ON "file" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "file_userId_updatedAt_idx" ON "file" USING btree ("user_id","updated_at");--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_blob_pathname_unique" UNIQUE("blob_pathname");